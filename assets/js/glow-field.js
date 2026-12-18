/* =========================================================================
   Mint — cursor glow (hero, open space top-right, out to the window edge)
   While the cursor is over the open space beside the hero headline, a wide,
   soft light-grey glow follows it, lagging a little behind. Leave the area
   and the glow fades out.

   Markup (inside the hero <section>):
     <canvas data-glow-zone></canvas>    ← positioned and sized by this script
     …data-glow-stop on the element the area should end above (the aside copy)
     …data-glow-avoid on anything inside the area that should not trigger it

   Desktop with a mouse only (≥1024px). Off with reduced motion.
   ========================================================================= */
(() => {
  const RADIUS = 340;            // px, size of the glow
  const STRENGTH = 0.075;        // peak alpha at the centre (subtle)
  const RGB = '225,225,225';     // light grey

  const fine = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1024px)');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function glow(canvas) {
    const section = canvas.closest('section');
    const stop = section.querySelector('[data-glow-stop]');
    const avoid = [...section.querySelectorAll('[data-glow-avoid]')];
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, zone = null;
    const mouse = { cx: -1e4, cy: -1e4 };
    let inside = false, presence = 0, gx = 0, gy = 0, raf = 0, last = 0;

    // the canvas covers the whole hero, edge to edge of the window (not just the
    // 1376px column), so the glow is never clipped into a box on wide screens;
    // `zone` (open space top-right, out to the window edge) is only where the cursor has to be.
    let zoneBox = null;   // zone, relative to the canvas
    function layout() {
      const s = section.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;      // window width without the scrollbar
      const off = Math.round(s.left);                         // section's left edge in the window
      const bottom = stop ? stop.getBoundingClientRect().top - s.top - 32 : s.height * 0.4;
      zoneBox = { x0: off + Math.round(s.width * 0.45), y0: 0, x1: vw, y1: bottom };
      W = Math.max(1, vw);
      H = Math.max(1, Math.round(s.height));
      Object.assign(canvas.style, { left: -off + 'px', top: '0px', width: W + 'px', height: H + 'px' });
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function check() {
      zone = canvas.getBoundingClientRect();
      const lx = mouse.cx - zone.left, ly = mouse.cy - zone.top;
      const now = fine.matches && zoneBox &&
        lx >= zoneBox.x0 && lx <= zoneBox.x1 && ly >= zoneBox.y0 && ly <= zoneBox.y1 &&
        !avoid.some((el) => {
          const r = el.getBoundingClientRect();
          return mouse.cx >= r.left && mouse.cx <= r.right && mouse.cy >= r.top && mouse.cy <= r.bottom;
        });
      if (now && presence < 0.02) { gx = mouse.cx - zone.left; gy = mouse.cy - zone.top; }  // appear where the cursor is
      inside = now;
      if (inside) start();
    }

    function frame(now) {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const k = Math.min(2.2, dt * 60);
      presence += ((inside ? 1 : 0) - presence) * (inside ? 0.05 : 0.04) * k;
      const tx = mouse.cx - zone.left, ty = mouse.cy - zone.top;
      if (inside) { gx += (tx - gx) * 0.08 * k; gy += (ty - gy) * 0.08 * k; }

      ctx.clearRect(0, 0, W, H);
      const a = STRENGTH * presence;
      if (a > 0.001) {
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, RADIUS);
        g.addColorStop(0, `rgba(${RGB},${a})`);
        g.addColorStop(0.35, `rgba(${RGB},${a * 0.55})`);
        g.addColorStop(0.7, `rgba(${RGB},${a * 0.15})`);
        g.addColorStop(1, `rgba(${RGB},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      if (inside || presence > 0.003) raf = requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, W, H); last = 0; }
    }
    const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      mouse.cx = e.clientX; mouse.cy = e.clientY;
      check();
    }, { passive: true });
    document.addEventListener('pointerleave', () => { mouse.cx = mouse.cy = -1e4; check(); });
    window.addEventListener('blur', () => { mouse.cx = mouse.cy = -1e4; check(); });
    window.addEventListener('scroll', () => { if (inside || presence > 0) check(); }, { passive: true });

    let rt = 0;
    new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { layout(); check(); }, 80); }).observe(section);
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { layout(); check(); }, 80); });   // the section stops growing at 1376px; the window doesn't
    layout();
    zone = canvas.getBoundingClientRect();
  }

  const boot = () => document.querySelectorAll('[data-glow-zone]').forEach(glow);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
