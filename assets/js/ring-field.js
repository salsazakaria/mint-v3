/* ==========================================================================
   Mint — cursor ring field ("Connect to your [agent]" section, sign-in popup)
   --------------------------------------------------------------------------
   Inspired by the particle ring on antigravity.google, rebuilt from scratch
   for Mint in plain Canvas 2D:

   - A field of evenly scattered particles (jittered grid ~ Poisson spacing).
   - A large ring follows the cursor with a soft, lagging ease.
   - Particles near the ring wake up: they grow, brighten, point outward
     (radially) and get pushed out a little, with slow noise so the band
     breathes instead of looking like a perfect circle.
   - Mint version: every particle is a small RECTANGLE (not an oval), in
     white / dark grey / mid grey (black & white), swept around the ring by angle
     (data-palette="rainbow" swaps in a red-led rainbow).

   No cursor (touch, or pointer outside): the ring drifts on a slow path.
   Click / tap: a soft ripple travels out from the point and nudges particles.
   Pauses off-screen and in hidden tabs. prefers-reduced-motion: one still
   frame with the ring centred.

   Usage: <div data-ring-field></div>   (fills its box; absolutely position it)
   Optional: data-hover-reveal  (desktop: hidden until the cursor is over the field, fades out when it leaves)
   Optional: data-anchor  (selector: on touch / phones the ring centres on it, as if the cursor were there)
             data-spacing (px between particles, default 20)
             data-radius  (ring radius as a share of the shorter side, default 0.36)
             data-palette ("mono" default: black & white · "rainbow": Mint red with a thin sweep of
                           orange, yellow, green, blue and violet — used only on the create page)
   ========================================================================== */
(() => {
  'use strict';

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(pointer: fine)').matches;

  // palettes, swept around the ring (first and last stop match so the loop is seamless)
  const PALETTES = {
    mono: [
      [255, 255, 255], // white
      [92, 92, 92],    // dark grey
      [160, 160, 160], // mid grey
      [255, 255, 255], // back to white
    ],
    // Mint red holds about two thirds of the ring; the rest is a soft rainbow
    rainbow: [
      [242, 65, 46],   // Mint red
      [242, 65, 46],
      [242, 65, 46],
      [255, 96, 64],   // warm red
      [242, 65, 46],
      [242, 65, 46],
      [255, 140, 60],  // orange
      [250, 204, 90],  // yellow
      [120, 210, 140], // green
      [90, 170, 255],  // blue
      [170, 120, 255], // violet
      [240, 90, 150],  // pink
      [242, 65, 46],   // back to Mint red
    ],
  };

  const hash = (i) => {
    let x = (i * 2654435761) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
    return (x >>> 0) / 4294967295;
  };
  // cheap smooth value noise (2D)
  const h2 = (x, y) => hash((x * 73856093) ^ (y * 19349663));
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  function paletteAt(PALETTE, t) {
    const n = PALETTE.length - 1;
    const f = ((t % 1) + 1) % 1 * n;
    const i = Math.floor(f), k = f - i;
    const a = PALETTE[i], b = PALETTE[Math.min(i + 1, n)];
    return [lerp(a[0], b[0], k) | 0, lerp(a[1], b[1], k) | 0, lerp(a[2], b[2], k) | 0];
  }

  function field(root) {
    const SPACING = parseFloat(root.dataset.spacing || '20');
    const RADIUS_SHARE = parseFloat(root.dataset.radius || '0.36');
    const PAL = PALETTES[root.dataset.palette] || PALETTES.mono;
    // optional: element the ring centres on when there is no cursor (touch / small screens)
    const anchor = root.dataset.anchor ? document.querySelector(root.dataset.anchor) : null;
    const touchLike = window.matchMedia('(max-width: 767px), (hover: none)');
    // optional: data-hover-reveal — on desktop the field stays hidden until the cursor is over it
    const hoverReveal = 'hoverReveal' in root.dataset;
    let presence = 0;

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    root.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let w = 0, h = 0, dpr = 1, R = 300;
    let px, py, seed; // particle base positions + per-particle random
    let running = false, visible = false, raf = 0, t0 = performance.now();
    const ring = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0, active: false };
    // click / tap ripples
    const ripples = [];
    const RIPPLE_SPEED = 520;   // px per second
    const RIPPLE_WIDTH = 50;    // thickness of the wave, px
    const RIPPLE_PUSH = 9;      // max outward nudge, px
    const RIPPLE_LIFE = 1.6;    // seconds

    function resize() {
      const r = root.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      R = Math.min(w, h) * RADIUS_SHARE + Math.max(w, h) * 0.08;

      // jittered grid gives even, Poisson-like spacing without clumps
      const s = w < 640 ? SPACING * 0.9 : SPACING;
      const cols = Math.ceil(w / s) + 1, rows = Math.ceil(h / s) + 1;
      const n = cols * rows;
      px = new Float32Array(n); py = new Float32Array(n); seed = new Float32Array(n);
      let k = 0;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
        px[k] = (i + 0.15 + hash(k * 3 + 1) * 0.7) * s - s * 0.5;
        py[k] = (j + 0.15 + hash(k * 3 + 2) * 0.7) * s - s * 0.5;
        seed[k] = hash(k * 3 + 3);
      }
      if (!ring.x && !ring.y) {
        ring.x = target.x = w * 0.5; ring.y = target.y = h * 0.45;
        if (anchor && touchLike.matches) {
          const ar = anchor.getBoundingClientRect(), rr = root.getBoundingClientRect();
          ring.x = target.x = ar.left - rr.left + ar.width / 2;
          ring.y = target.y = ar.top - rr.top + ar.height / 2;
        }
      }
      draw(performance.now());
    }

    function draw(now) {
      const t = (now - t0) / 1000;

      // where the ring wants to be
      if (pointer.active) {
        target.x = pointer.x; target.y = pointer.y;
      } else if (anchor && touchLike.matches) {
        // phones / touch: act as if the cursor rests on the anchor (e.g. the agent name),
        // with a gentle sway so it still feels alive
        const ar = anchor.getBoundingClientRect(), rr = root.getBoundingClientRect();
        target.x = ar.left - rr.left + ar.width / 2 + Math.sin(t * 0.6) * 10;
        target.y = ar.top - rr.top + ar.height / 2 + Math.cos(t * 0.5) * 8;
      } else {
        // slow ambient drift around the middle
        target.x = w * (0.5 + 0.12 * Math.sin(t * 0.21));
        target.y = h * (0.45 + 0.10 * Math.cos(t * 0.17));
      }
      const reveal = hoverReveal && !touchLike.matches;
      if (reveal) {
        // appear where the cursor is (no slide-in from the middle), fade with presence
        if (pointer.active && presence < 0.02) { ring.x = pointer.x; ring.y = pointer.y; }
        presence += ((pointer.active ? 1 : 0) - presence) * (pointer.active ? 0.06 : 0.035);
      } else presence = 1;
      const ease = pointer.active ? 0.045 : (anchor && touchLike.matches ? 0.06 : 0.012);
      ring.x += (target.x - ring.x) * ease;
      ring.y += (target.y - ring.y) * ease;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // drop finished ripples
      for (let q = ripples.length - 1; q >= 0; q--) if ((now - ripples[q].start) / 1000 > RIPPLE_LIFE) ripples.splice(q, 1);
      if (presence < 0.004) return;   // hidden until hovered (data-hover-reveal, desktop)

      const band = 0.24;           // ring thickness, as a share of R
      const push = R * 0.06;       // outward displacement at the band
      const n = px.length;
      for (let k = 0; k < n; k++) {
        const x0 = px[k], y0 = py[k];
        const dx = x0 - ring.x, dy = y0 - ring.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;

        // wobble the ring's radius with noise so it breathes
        const wob = noise(x0 * 0.006 + t * 0.25, y0 * 0.006 - t * 0.2);
        const nd = d / (R * (0.92 + wob * 0.16));
        const g = (nd - 1) / band;
        let vis = Math.exp(-g * g);                       // the bright band
        vis += Math.max(0, 0.55 - nd) * 0.12;             // faint glow inside
        const sparkle = noise(x0 * 0.03 + 50, y0 * 0.03 + t * 0.6);
        vis *= 0.55 + sparkle * 0.9;
        vis *= 0.65 + seed[k] * 0.5;
        // click ripples: a soft ring of light that travels outward and nudges particles
        let rpx = 0, rpy = 0;
        for (let q = 0; q < ripples.length; q++) {
          const rp = ripples[q], age = (now - rp.start) / 1000;
          const rdx = x0 - rp.x, rdy = y0 - rp.y, rd = Math.sqrt(rdx * rdx + rdy * rdy) || 1;
          const front = age * RIPPLE_SPEED, fall = Math.pow(1 - age / RIPPLE_LIFE, 2);
          const wave = Math.exp(-Math.pow((rd - front) / RIPPLE_WIDTH, 2)) * fall;
          if (wave < 0.01) continue;
          vis += wave * 1.1 * (0.6 + seed[k] * 0.6);
          rpx += (rdx / rd) * wave * RIPPLE_PUSH; rpy += (rdy / rd) * wave * RIPPLE_PUSH;
        }
        if (vis < 0.06) continue;

        const ux = dx / d, uy = dy / d;
        const out = push * Math.exp(-g * g) * (0.6 + wob);
        const x = x0 + ux * out + rpx, y = y0 + uy * out + rpy;

        // rectangle, pointing away from the ring's centre
        const len = 2 + vis * 6.5;
        const wid = vis > 0.55 ? 2 : 1.5;
        const ang = Math.atan2(uy, ux) / (Math.PI * 2) + 0.5;     // 0..1 around the ring
        const [r, gg, b] = paletteAt(PAL, ang + t * 0.03 + (seed[k] - 0.5) * 0.08);
        const a = Math.min(0.8, vis * 0.95) * presence;   // capped so text over the field stays crisp

        ctx.setTransform(ux * dpr, uy * dpr, -uy * dpr, ux * dpr, x * dpr, y * dpr);
        ctx.fillStyle = `rgba(${r},${gg},${b},${a.toFixed(3)})`;
        ctx.fillRect(-len / 2, -wid / 2, len, wid);
      }
    }

    function frame(now) { draw(now); raf = requestAnimationFrame(frame); }
    function start() {
      if (running || REDUCED || !visible || document.hidden) return;
      running = true; raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; cancelAnimationFrame(raf); }

    // the field sits behind content, so track the pointer on window
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' && FINE) return;
      const r = root.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      pointer.active = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      pointer.x = x; pointer.y = y;
    }, { passive: true });
    document.addEventListener('pointerleave', () => { pointer.active = false; });
    // a click or tap anywhere over the field (buttons included) sends out a ripple
    window.addEventListener('pointerdown', (e) => {
      if (REDUCED) return;
      const r = root.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) return;
      ripples.push({ x, y, start: performance.now() });
      if (ripples.length > 4) ripples.shift();
    }, { passive: true });

    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(root);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    let rt;
    new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(resize, 120); }).observe(root);
    resize();
  }

  const boot = () => document.querySelectorAll('[data-ring-field]').forEach(field);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
