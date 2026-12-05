/* =========================================================================
   Mint — cursor swarm (hero, empty area top-right)
   While the cursor is over the open space beside the hero headline, a small
   swarm of tiny square pixels gathers around it and trails it as it moves.
   Leave the area and the swarm fades away. No shape is formed.

   Markup (inside the hero <section>):
     <canvas data-swarm-zone></canvas>     ← positioned and sized by this script
     …data-swarm-stop on the element the area should end above (the aside copy)
     …data-swarm-avoid on anything inside the area that should not trigger it (the video)

   Desktop with a mouse only (≥1024px). Off with reduced motion.
   ========================================================================= */
(() => {
  const COUNT = 170;
  const OPACITY = 0.78;
  const WHITE = '240,240,240';
  const GREY = '100,100,100';
  const PX = 1.25;             // tiny pixels

  const fine = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1024px)');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const gauss = () => {
    const u = Math.random() || 1e-6, v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v);
  };

  function swarm(canvas) {
    const section = canvas.closest('section');
    const stop = section.querySelector('[data-swarm-stop]');
    const avoid = [...section.querySelectorAll('[data-swarm-avoid]')];
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, zone = null;     // zone: canvas rect in viewport px
    const mouse = { cx: -1e4, cy: -1e4 };       // last client position
    let inside = false, presence = 0, t = 0, raf = 0, last = 0;

    const parts = Array.from({ length: COUNT }, () => {
      const r = 18 + Math.pow(Math.random(), 1.15) * 210;  // wide, loose spread around the cursor
      return {
        x: 0, y: 0, vx: 0, vy: 0,
        a: Math.random() * 6.2832,
        r,
        w: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.9),
        k: 0.012 + Math.random() * 0.03,                    // how tightly it follows
        ph: Math.random() * 6.2832,
        white: Math.random() < 0.5,
        a0: 0.45 + Math.random() * 0.55,
      };
    });

    function layout() {
      const s = section.getBoundingClientRect();
      const left = Math.round(s.width * 0.45);
      const bottom = stop ? stop.getBoundingClientRect().top - s.top - 32 : s.height * 0.4;
      W = Math.max(1, Math.round(s.width - left));
      H = Math.max(1, Math.round(bottom));
      canvas.style.left = left + 'px';
      canvas.style.top = '0px';
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function check() {
      zone = canvas.getBoundingClientRect();
      const now = fine.matches &&
        mouse.cx >= zone.left && mouse.cx <= zone.right &&
        mouse.cy >= zone.top && mouse.cy <= zone.bottom &&
        !avoid.some((el) => {
          const r = el.getBoundingClientRect();
          return mouse.cx >= r.left && mouse.cx <= r.right && mouse.cy >= r.top && mouse.cy <= r.bottom;
        });
      if (now && !inside && presence < 0.05) {
        // arriving fresh: burst out from the cursor
        const x = mouse.cx - zone.left, y = mouse.cy - zone.top;
        for (const p of parts) {
          p.x = x + gauss() * 30; p.y = y + gauss() * 30;
          p.vx = gauss() * 1.5; p.vy = gauss() * 1.5;
        }
      }
      inside = now;
      if (inside) start();
    }

    function frame(now) {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      t += dt;
      const k = Math.min(2.2, dt * 60);

      presence += ((inside ? 1 : 0) - presence) * (inside ? 0.08 : 0.06) * k;

      const mx = mouse.cx - zone.left, my = mouse.cy - zone.top;
      ctx.clearRect(0, 0, W, H);
      const fam = { [WHITE]: [], [GREY]: [] };

      for (const p of parts) {
        const ang = p.a + t * p.w;
        const rr = p.r * (1 + 0.25 * Math.sin(t * 0.7 + p.ph));
        const tx = mx + Math.cos(ang) * rr;
        const ty = my + Math.sin(ang) * rr * 0.8;
        p.vx = (p.vx + (tx - p.x) * p.k * k + Math.sin(t * 2.3 + p.ph) * 0.06) * Math.pow(0.9, k);
        p.vy = (p.vy + (ty - p.y) * p.k * k + Math.cos(t * 1.9 + p.ph) * 0.06) * Math.pow(0.9, k);
        p.x += p.vx * k;
        p.y += p.vy * k;
        (p.white ? fam[WHITE] : fam[GREY]).push(p);
      }

      for (const rgb of [GREY, WHITE]) {
        for (const p of fam[rgb]) {
          const a = OPACITY * presence * p.a0;
          if (a < 0.01) continue;
          ctx.fillStyle = `rgba(${rgb},${a.toFixed(3)})`;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), PX, PX);
        }
      }

      if (inside || presence > 0.004) raf = requestAnimationFrame(frame);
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
    layout();
    zone = canvas.getBoundingClientRect();
  }

  const boot = () => document.querySelectorAll('[data-swarm-zone]').forEach(swarm);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
