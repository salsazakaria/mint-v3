/* =========================================================================
   Mint — topology brush (bento cell 01, Clean topology)
   A slowly turning torus drawn as a wireframe. At rest it looks like a raw
   scan: vertices jittered, stray triangle diagonals, uneven edges. Move the
   cursor over it and the mesh under the cursor snaps into clean quad edge
   loops; the two loops nearest the cursor light up like an edge-loop
   selection. Cleaned areas linger, then slowly relax back. A small readout
   counts how much of the mesh is clean.

   Markup:
     <article data-topo-host>            ← receives the pointer
       <canvas data-topo></canvas>       ← sized to its box
       <span data-topo-readout></span>   ← optional "clean 62%" readout
     </article>

   Touch screens: an automatic "cursor" drifts over the mesh while in view.
   Reduced motion: a still, fully clean mesh.
   ========================================================================= */
(() => {
  const U = 32, V = 14;           // segments around the ring / around the tube
  const R = 1, r = 0.42;          // torus radii
  const MESSY = 0.085;
  const HOLD = 2.5;               // seconds a cleaned vertex stays clean before it starts to relax            // how far raw vertices wander off the surface

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noHover = matchMedia('(hover: none)').matches;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rnd = (n = 1) => (Math.random() * 2 - 1) * n;

  function topo(canvas) {
    const host = canvas.closest('[data-topo-host]') || canvas.parentElement;
    const readout = host.querySelector('[data-topo-readout]');
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, scale = 1, cx = 0, cy = 0;

    // ---- mesh
    const N = U * V;
    const base = new Float32Array(N * 3), noise = new Float32Array(N * 3);
    const f = new Float32Array(N);                    // 0 raw … 1 clean
    const sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N);
    const diag = new Uint8Array(N);                   // which diagonal each quad has
    const ph = new Float32Array(N);
    const touched = new Float32Array(N);              // last time the brush cleaned each vertex
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const k = i * V + j, u = (i / U) * 6.2832, v = (j / V) * 6.2832;
      base[k * 3] = (R + r * Math.cos(v)) * Math.cos(u);
      base[k * 3 + 1] = r * Math.sin(v);
      base[k * 3 + 2] = (R + r * Math.cos(v)) * Math.sin(u);
      noise[k * 3] = rnd(MESSY); noise[k * 3 + 1] = rnd(MESSY); noise[k * 3 + 2] = rnd(MESSY);
      diag[k] = Math.random() < 0.5 ? 0 : 1;
      ph[k] = Math.random() * 6.2832;
      if (reduce) f[k] = 1;
    }
    const hu = new Float32Array(V), hv = new Float32Array(U);  // loop highlight levels

    const ptr = { x: 0, y: 0, in: false };
    let inView = false, raf = 0, last = 0, t = 0;
    let tilt = 0.95, tiltT = 0.95, yaw = 0, yawT = 0;

    function size() {
      const b = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(b.width)); H = Math.max(1, Math.round(b.height));
      dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scale = Math.min(W * 0.29, H * 0.42);
      cx = W / 2; cy = H * 0.46;   // a touch high: the tilted ring reads bottom-heavy
    }

    function project(spin) {
      const ca = Math.cos(spin + yaw), sa = Math.sin(spin + yaw);
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      for (let k = 0; k < N; k++) {
        const m = 1 - f[k];
        const w = Math.sin(t * 0.9 + ph[k]) * 0.35 + 0.65;           // raw vertices shimmer a little
        let x = base[k * 3] + noise[k * 3] * m * w;
        let y = base[k * 3 + 1] + noise[k * 3 + 1] * m * w;
        let z = base[k * 3 + 2] + noise[k * 3 + 2] * m * w;
        // spin around Y, then tilt around X
        const x1 = x * ca - z * sa, z1 = x * sa + z * ca;
        const y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
        const p = 3.6 / (3.6 + z2);
        sx[k] = cx + x1 * scale * p;
        sy[k] = cy + y2 * scale * p;
        sz[k] = z2;
      }
    }

    // depth → 0 (back) … 1 (front)
    const front = (k) => Math.min(1, Math.max(0, (1.45 - sz[k]) / 2.9));

    function seg(a, b, alpha, width, rgb) {
      if (alpha < 0.012) return;
      ctx.strokeStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
      ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(sx[a], sy[a]); ctx.lineTo(sx[b], sy[b]); ctx.stroke();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';
      const id = (i, j) => ((i + U) % U) * V + ((j + V) % V);

      // stray triangle diagonals (only where the mesh is still raw)
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
        const a = id(i, j), b = id(i + 1, j + 1), c = id(i + 1, j), d = id(i, j + 1);
        const [p, q] = diag[a] ? [a, b] : [c, d];
        const raw = 1 - (f[p] + f[q]) / 2;
        seg(p, q, raw * raw * 0.2 * (0.3 + 0.7 * (front(p) + front(q)) / 2), 1, '110,110,110');
      }
      // edges: rings (constant j) and tube loops (constant i)
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
        const a = id(i, j);
        for (const [b, hl] of [[id(i + 1, j), hu[j]], [id(i, j + 1), hv[i]]]) {
          const c = (f[a] + f[b]) / 2;
          const fr = (front(a) + front(b)) / 2;
          const depth = 0.18 + 0.82 * fr;
          // raw: grey and faint; clean: white and steady; selected loop: brightest
          const g = Math.round(100 + 145 * c + 10 * hl);
          const alpha = depth * (0.26 + 0.54 * c + 0.4 * hl * fr);
          seg(a, b, Math.min(1, alpha), 1 + 0.25 * c + 0.6 * hl * fr, `${g},${g},${g}`);
        }
      }
      // vertices on the selected loops: tiny squares, like an editor's verts
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
        const k = i * V + j, h = Math.max(hu[j], hv[i]) * front(k);
        if (h < 0.15) continue;
        ctx.fillStyle = `rgba(255,255,255,${(h * 0.9).toFixed(3)})`;
        ctx.fillRect(Math.round(sx[k] - 1), Math.round(sy[k] - 1), 2, 2);
      }
    }

    function step(dt) {
      t += dt;
      const k60 = Math.min(2.2, dt * 60);
      let px = ptr.x, py = ptr.y, active = ptr.in;
      if (noHover && inView && !ptr.in) {      // touch: a drifting brush
        px = cx + Math.cos(t * 0.55) * scale * 1.05;
        py = cy + Math.sin(t * 0.8) * scale * 0.4;
        active = true;
      }
      if (active) {
        tiltT = 0.95 + ((py - cy) / H) * 0.5;
        yawT = ((px - cx) / W) * 0.6;
      } else { tiltT = 0.95; yawT = 0; }
      tilt += (tiltT - tilt) * 0.04 * k60;
      yaw += (yawT - yaw) * 0.04 * k60;

      project(t * 0.12);

      // brush: clean the vertices near the cursor (front faces only)
      const rad = scale * 0.8;
      let best = -1, bestD = 1e9, clean = 0;
      for (let k = 0; k < N; k++) {
        let goal = 0;
        if (active) {
          const d = Math.hypot(sx[k] - px, sy[k] - py);
          goal = (1 - smooth(rad * 0.45, rad, d)) * smooth(0.15, 0.5, front(k));
          if (d < bestD && front(k) > 0.45) { bestD = d; best = k; }
        }
        if (goal > f[k]) { f[k] += (goal - f[k]) * 0.14 * k60; touched[k] = t; }   // snaps clean quickly
        else if (t - touched[k] > HOLD) f[k] = Math.max(0, f[k] - 0.0025 * k60);   // holds, then relaxes slowly
        clean += f[k];
      }
      // edge-loop selection under the cursor
      const selI = best >= 0 && bestD < rad ? Math.floor(best / V) : -1;
      const selJ = best >= 0 && bestD < rad ? best % V : -1;
      for (let j = 0; j < V; j++) hu[j] += ((j === selJ ? 1 : 0) - hu[j]) * 0.12 * k60;
      for (let i = 0; i < U; i++) hv[i] += ((i === selI ? 1 : 0) - hv[i]) * 0.12 * k60;

      if (readout) readout.textContent = `quads ${U * V} · clean ${Math.round((clean / N) * 100)}%`;
    }

    function frame(now) {
      raf = 0;
      if (!inView || document.hidden) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      step(dt); draw();
      raf = requestAnimationFrame(frame);
    }
    const start = () => { if (!raf && !reduce) { last = 0; raf = requestAnimationFrame(frame); } };

    const local = (e) => { const b = canvas.getBoundingClientRect(); ptr.x = e.clientX - b.left; ptr.y = e.clientY - b.top; };
    host.addEventListener('pointermove', (e) => { local(e); ptr.in = true; });
    host.addEventListener('pointerleave', () => { ptr.in = false; });
    if (noHover) host.addEventListener('pointerup', () => { ptr.in = false; });

    new IntersectionObserver((es) => { inView = es[0].isIntersecting; if (inView) start(); }, { threshold: 0.15 }).observe(host);
    document.addEventListener('visibilitychange', start);
    new ResizeObserver(() => { size(); if (reduce) { project(0.6); draw(); } }).observe(canvas);
    size();
    if (reduce) { project(0.6); draw(); if (readout) readout.textContent = `quads ${U * V} · clean 100%`; }
  }

  const boot = () => document.querySelectorAll('[data-topo]').forEach(topo);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
