/* =========================================================================
   Mint — M field (closing CTA)
   A loose cloud of tiny square pixels drifts over the panel. As the cursor
   gets close, the pixels nearest it fly into place on the Mint M, and the
   whole mark resolves once the cursor reaches the middle. Move away and the
   swarm dissolves back into the cloud.

   Markup:
     <div data-m-field-host>                 ← box that receives the pointer
       <div data-m-field></div>              ← canvas layer (absolute inset-0)
       <div data-m-field-quiet>…</div>       ← optional: pixels behind it are dimmed
     </div>

   The M is the 5 × 4 block grid of the Mint logo (assets/img/logo-m.svg).
   On touch screens the mark forms on its own when the panel is in view.
   With reduced motion the mark is drawn once, fully formed.
   ========================================================================= */
(() => {
  // [col, row] of the twelve blocks in the Mint M (5 columns × 4 rows)
  const BLOCKS = [[0,0],[0,1],[0,2],[0,3],[1,0],[2,1],[2,2],[2,3],[3,0],[4,1],[4,2],[4,3]];
  const FILLED = new Set(BLOCKS.map(([c, r]) => c + ',' + r));
  const isFilled = (c, r) => FILLED.has(c + ',' + r);

  // Colours
  const GREY  = [110, 110, 110];   // loose pixels
  const DARK  = [100, 100, 100];   // formed mark, grey half (same grey as the feature icons)
  const WHITE = [240, 240, 240];   // formed mark, white half
  const AMBIENT = [92, 92, 92];    // background field

  const OPACITY = 0.78;            // overall strength of the whole field
  const BUCKETS = 12;              // formation levels drawn in batches

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noHover = matchMedia('(hover: none)').matches;

  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const gauss = () => {
    // Box–Muller, clipped so nothing starts miles away
    const u = Math.random() || 1e-6, v = Math.random();
    return Math.max(-2.2, Math.min(2.2, Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v)));
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  function field(root) {
    const host = root.closest('[data-m-field-host]') || root.parentElement;
    const quietEl = host.querySelector('[data-m-field-quiet]');
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;opacity:' + OPACITY;
    root.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let W = 0, H = 0, dpr = 1;
    let parts = [], ambient = [];
    let cell = 0, step = 4, px = 2, cx0 = 0, cy0 = 0;
    let quiet = null;                       // {x0,y0,x1,y1} in canvas px
    const pointer = { x: 0, y: 0, inside: false };
    let presence = 0;                       // eases 0→1 while the cursor is in the panel
    let inView = false, raf = 0, last = 0, t = 0;

    // fill styles for each formation level, per colour family (grey / white)
    const styles = { grey: [], white: [] };
    for (let i = 0; i < BUCKETS; i++) {
      const f = i / (BUCKETS - 1);
      const a = 0.16 + 0.8 * f;
      const m = mix(GREY, DARK, f), w = mix(GREY, WHITE, f);
      styles.grey.push(`rgba(${m[0] | 0},${m[1] | 0},${m[2] | 0},${a.toFixed(3)})`);
      styles.white.push(`rgba(${w[0] | 0},${w[1] | 0},${w[2] | 0},${a.toFixed(3)})`);
    }

    function build() {
      const r = host.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const small = W < 640;
      step = small ? 3 : 4;
      px = small ? 1.5 : 2;
      if (quietEl) {
        const q = quietEl.getBoundingClientRect();
        quiet = { x0: q.left - r.left, y0: q.top - r.top, x1: q.right - r.left, y1: q.bottom - r.top };
      }

      // desktop: the mark fills the panel behind the copy.
      // phones: the copy sits low in the panel and the mark takes the space above it.
      const areaTop = small && quiet ? 32 : 0;
      const areaH = small && quiet ? Math.max(120, quiet.y0 - 24 - areaTop) : H;
      cell = Math.min((W * (small ? 0.72 : 0.6)) / 5, (areaH * (small ? 0.78 : 0.8)) / 4, 128);
      cell = Math.max(step * 6, Math.round(cell / step) * step);   // keep edges on the lattice
      cx0 = Math.round((W - cell * 5) / 2 / step) * step;
      cy0 = Math.round((areaTop + (areaH - cell * 4) / 2) / step) * step;

      // ---- targets on the mark: outline, a second inner line, sparse fill
      const seen = new Set();
      const targets = [];
      const add = (x, y, kind) => {
        const sx = Math.round(x / step) * step, sy = Math.round(y / step) * step;
        const k = sx + ',' + sy;
        if (seen.has(k)) return;
        seen.add(k);
        targets.push([sx, sy, kind]);
      };
      const n = Math.round(cell / step);
      for (const [c, rr] of BLOCKS) {
        const x0 = cx0 + c * cell, y0 = cy0 + rr * cell;
        // each side that faces empty space is part of the outline
        const sides = [
          [!isFilled(c, rr - 1), (i) => [x0 + i * step, y0], (i) => [x0 + i * step, y0 + step]],
          [!isFilled(c, rr + 1), (i) => [x0 + i * step, y0 + cell - step], (i) => [x0 + i * step, y0 + cell - 2 * step]],
          [!isFilled(c - 1, rr), (i) => [x0, y0 + i * step], (i) => [x0 + step, y0 + i * step]],
          [!isFilled(c + 1, rr), (i) => [x0 + cell - step, y0 + i * step], (i) => [x0 + cell - 2 * step, y0 + i * step]],
        ];
        for (const [open, edge, inner] of sides) {
          if (!open) continue;
          for (let i = 0; i < n; i++) {
            add(...edge(i), 0);
            if (Math.random() < 0.45) add(...inner(i), 1);
          }
        }
        // sparse fill inside the block
        for (let iy = 2; iy < n - 2; iy++)
          for (let ix = 2; ix < n - 2; ix++)
            if (Math.random() < 0.05) add(x0 + ix * step, y0 + iy * step, 2);
      }

      const spread = cell * 0.9;
      parts = targets.map(([tx, ty, kind]) => {
        const hx = tx + gauss() * spread, hy = ty + gauss() * spread;
        return {
          tx, ty, hx, hy, x: hx, y: hy, vx: 0, vy: 0, f: 0,
          kind,
          white: Math.random() < 0.5,              // random mix of white and grey
          rate: 0.035 + Math.random() * 0.07,     // how quickly this pixel answers
          ph: Math.random() * 6.2832,
          dq: 1,
        };
      });

      // ---- background field: jittered grid of faint pixels
      ambient = [];
      const gap = small ? 22 : 26;
      for (let y = gap / 2; y < H; y += gap)
        for (let x = gap / 2; x < W; x += gap) {
          if (Math.random() < 0.25) continue;
          const hx = x + (Math.random() - 0.5) * gap * 0.8, hy = y + (Math.random() - 0.5) * gap * 0.8;
          ambient.push({ hx, hy, x: hx, y: hy, vx: 0, vy: 0, a: 0.18 + Math.random() * 0.22, ph: Math.random() * 6.2832 });
        }

      // dim pixels that sit behind the copy so it stays crisp
      for (const p of parts) p.dq = quietFactor(p.tx, p.ty);
      for (const p of ambient) p.dq = quietFactor(p.hx, p.hy);

      if (reduceMotion) {
        for (const p of parts) { p.f = 1; p.x = p.tx; p.y = p.ty; }
        draw();
      }
    }

    function quietFactor(x, y) {
      if (!quiet) return 1;
      const m = 28;
      const dx = Math.max(quiet.x0 - x, 0, x - quiet.x1);
      const dy = Math.max(quiet.y0 - y, 0, y - quiet.y1);
      return 0.45 + 0.55 * smooth(0, m, Math.hypot(dx, dy));
    }

    function update(dt) {
      t += dt;
      const k = Math.min(2.2, dt * 60);       // frame-rate independence

      // where the "cursor" is: the real one, or the mark's centre on touch screens
      let px0 = pointer.x, py0 = pointer.y, want = pointer.inside ? 1 : 0;
      if (noHover && !pointer.inside) {
        px0 = cx0 + cell * 2.5; py0 = cy0 + cell * 2; want = inView ? 1 : 0;
      }
      presence += (want - presence) * (want > presence ? 0.06 : 0.03) * k;

      const near = cell * 2.4, far = cell * 5.2;
      for (const p of parts) {
        const d = Math.hypot(p.tx - px0, p.ty - py0);
        const goal = presence * (1 - smooth(near, far, d));
        p.f += (goal - p.f) * p.rate * k;
        const e = p.f * p.f * (3 - 2 * p.f);

        // loose position drifts slowly; formed position sits on the lattice
        const lx = p.hx + Math.sin(t * 0.35 + p.ph) * 7;
        const ly = p.hy + Math.cos(t * 0.3 + p.ph * 1.3) * 7;
        const gx = lx + (p.tx - lx) * e, gy = ly + (p.ty - ly) * e;

        p.vx = (p.vx + (gx - p.x) * 0.07 * k) * Math.pow(0.8, k);
        p.vy = (p.vy + (gy - p.y) * 0.07 * k) * Math.pow(0.8, k);
        p.x += p.vx * k;
        p.y += p.vy * k;
      }

      // background pixels lean away from the cursor, then settle home
      const rep = 90;
      for (const a of ambient) {
        let fx = (a.hx - a.x) * 0.05, fy = (a.hy - a.y) * 0.05;
        if (pointer.inside) {
          const dx = a.x - pointer.x, dy = a.y - pointer.y, d = Math.hypot(dx, dy);
          if (d < rep && d > 0.01) {
            const s = (1 - d / rep) * 1.6;
            fx += (dx / d) * s; fy += (dy / d) * s;
          }
        }
        a.vx = (a.vx + fx * k) * Math.pow(0.82, k);
        a.vy = (a.vy + fy * k) * Math.pow(0.82, k);
        a.x += a.vx * k; a.y += a.vy * k;
      }
    }

    // batched draw: one fillStyle per formation level
    const batches = { grey: [], white: [] };
    for (let i = 0; i < BUCKETS; i++) { batches.grey.push([]); batches.white.push([]); }

    function draw() {
      ctx.clearRect(0, 0, W, H);

      for (const a of ambient) {
        const tw = 0.75 + 0.25 * Math.sin(t * 0.8 + a.ph);
        ctx.fillStyle = `rgba(${AMBIENT[0]},${AMBIENT[1]},${AMBIENT[2]},${(a.a * tw * a.dq).toFixed(3)})`;
        ctx.fillRect(Math.round(a.x), Math.round(a.y), px, px);
      }

      for (let i = 0; i < BUCKETS; i++) { batches.grey[i].length = 0; batches.white[i].length = 0; }
      for (const p of parts) {
        let f = p.f;
        if (f > 0.9) f -= 0.12 * (0.5 + 0.5 * Math.sin(t * 1.6 + p.ph));   // gentle shimmer once formed
        f *= p.kind === 2 ? 0.75 : 1;                                      // fill quieter than outline
        const b = Math.min(BUCKETS - 1, Math.max(0, Math.round(f * p.dq * (BUCKETS - 1))));
        (p.white ? batches.white : batches.grey)[b].push(p);
      }
      for (const fam of ['grey', 'white']) {
        for (let i = 0; i < BUCKETS; i++) {
          const list = batches[fam][i];
          if (!list.length) continue;
          ctx.fillStyle = styles[fam][i];
          for (const p of list) ctx.fillRect(Math.round(p.x), Math.round(p.y), px, px);
        }
      }
    }

    function frame(now) {
      raf = 0;
      if (!inView || document.hidden) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    }
    const start = () => { if (!raf && !reduceMotion) { last = 0; raf = requestAnimationFrame(frame); } };

    // ---- pointer
    const toLocal = (e) => {
      const r = host.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
    };
    host.addEventListener('pointerenter', (e) => { toLocal(e); pointer.inside = true; });
    host.addEventListener('pointermove', (e) => { toLocal(e); pointer.inside = true; });
    host.addEventListener('pointerleave', () => { pointer.inside = false; });
    if (noHover) host.addEventListener('pointerup', () => { pointer.inside = false; });

    // ---- visibility + size
    new IntersectionObserver((entries) => {
      for (const en of entries) {
        inView = en.isIntersecting && en.intersectionRatio > 0.35;
        if (inView) start();
      }
    }, { threshold: [0, 0.35, 0.6] }).observe(host);
    document.addEventListener('visibilitychange', start);

    let rt = 0;
    new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(build, 80); }).observe(host);
    build();
  }

  const boot = () => document.querySelectorAll('[data-m-field]').forEach(field);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
