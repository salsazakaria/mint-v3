/* ==========================================================================
   Mint — Dither engine
   --------------------------------------------------------------------------
   A tiny, dependency-free ordered-dither (Bayer 8x8) renderer.

   Every visual on the site is a "scene": a function that writes a brightness
   value (0..1) for each cell of a low-res grid. The engine thresholds that
   grid against a Bayer matrix and paints lit cells as pixels, then the canvas
   is upscaled with `image-rendering: pixelated` so each cell stays crisp.

   Usage (declarative, from HTML):
     <canvas data-dither="camera" data-cell="3"></canvas>

   Options (data-attributes):
     data-dither   scene name (see SCENES below)
     data-cell     CSS pixels per dither cell (default 3)
     data-color    lit-pixel colour (default #ffffff)
     data-accent   optional accent colour for the brightest cells
     data-fps      frame-rate cap (default 30)
     data-static   render a single frame only

   Scenes pause automatically when off-screen and honour
   `prefers-reduced-motion` (one still frame, no loop).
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

  // Hash-based value noise (2D) — cheap and good enough for terrain / grain.
  function hash(x, y) {
    let h = x * 374761393 + y * 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) {
    return noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;
  }

  /* ---------- rotation matrix (yaw * pitch) ---------- */
  function rotMat(yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    // R = Rx(pitch) * Ry(yaw)
    return [cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy];
  }

  /* ---------- signed distance primitives (scalar, allocation-free) ---------- */
  function sdRoundBox(x, y, z, bx, by, bz, r) {
    const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
    const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0);
    return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - r;
  }
  function sdSphere(x, y, z, r) {
    return Math.sqrt(x * x + y * y + z * z) - r;
  }
  function sdTorus(x, y, z, R, r) {
    const q = Math.sqrt(x * x + z * z) - R;
    return Math.sqrt(q * q + y * y) - r;
  }
  // Cylinder aligned with the Z axis
  function sdCylZ(x, y, z, r, h) {
    const dx = Math.sqrt(x * x + y * y) - r, dy = Math.abs(z) - h;
    const ax = Math.max(dx, 0), ay = Math.max(dy, 0);
    return Math.min(Math.max(dx, dy), 0) + Math.sqrt(ax * ax + ay * ay);
  }
  // Cylinder aligned with the Y axis
  function sdCylY(x, y, z, r, h) {
    return sdCylZ(x, z, y, r, h);
  }
  function sdCylX(x, y, z, r, h) {
    return sdCylZ(z, y, x, r, h);
  }

  /* ==========================================================================
     Raymarcher — renders any SDF into the brightness buffer.
     `make(t)` returns { sdf(x,y,z), radius, bg(x,y,u,v) }
     ========================================================================== */
  function raymarchScene(make, opts = {}) {
    const camZ = opts.camZ || 3.6;
    const focal = opts.focal || 1.7;
    const steps = opts.steps || 44;
    const light = (() => {
      const l = opts.light || [-0.55, 0.75, -0.55];
      const n = Math.hypot(l[0], l[1], l[2]);
      return [l[0] / n, l[1] / n, l[2] / n];
    })();

    return function (buf, cols, rows, t, aspectPx) {
      const sc = make(t);
      const sdf = sc.sdf;
      const R = sc.radius;
      const aspect = (cols / rows) * aspectPx;
      for (let j = 0; j < rows; j++) {
        const v = 1 - ((j + 0.5) / rows) * 2;
        for (let i = 0; i < cols; i++) {
          const u = (((i + 0.5) / cols) * 2 - 1) * aspect;
          let dx = u, dy = v, dz = focal;
          const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
          dx *= inv; dy *= inv; dz *= inv;
          const ox = 0, oy = 0, oz = -camZ;
          // bounding-sphere test (cheap early-out for empty space)
          const b = ox * dx + oy * dy + oz * dz;
          const c = ox * ox + oy * oy + oz * oz - R * R;
          const disc = b * b - c;
          let val = sc.bg ? sc.bg(i, j, u, v, cols, rows) : 0;
          if (disc > 0) {
            let tt = Math.max(-b - Math.sqrt(disc), 0);
            const tFar = -b + Math.sqrt(disc);
            let hit = false;
            let px = 0, py = 0, pz = 0;
            for (let s = 0; s < steps; s++) {
              px = ox + dx * tt; py = oy + dy * tt; pz = oz + dz * tt;
              const d = sdf(px, py, pz);
              if (d < 0.0015) { hit = true; break; }
              tt += d;
              if (tt > tFar) break;
            }
            if (hit) {
              // tetrahedral normal (4 evals)
              const e = 0.002;
              const a1 = sdf(px + e, py - e, pz - e);
              const a2 = sdf(px - e, py - e, pz + e);
              const a3 = sdf(px - e, py + e, pz - e);
              const a4 = sdf(px + e, py + e, pz + e);
              let nx = a1 - a2 - a3 + a4, ny = -a1 - a2 + a3 + a4, nz = -a1 + a2 - a3 + a4;
              const nl = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
              nx *= nl; ny *= nl; nz *= nl;
              const diff = Math.max(nx * light[0] + ny * light[1] + nz * light[2], 0);
              const rim = Math.pow(1 - Math.max(-(nx * dx + ny * dy + nz * dz), 0), 3);
              // cheap AO: one sample along the normal
              const ao = clamp(sdf(px + nx * 0.08, py + ny * 0.08, pz + nz * 0.08) / 0.08, 0, 1);
              val = 0.06 + diff * 0.78 * (0.55 + 0.45 * ao) + rim * 0.28;
              if (sc.shade) val = sc.shade(px, py, pz, nx, ny, nz, val);
            }
          }
          buf[j * cols + i] = val;
        }
      }
    };
  }

  /* ==========================================================================
     SCENES
     ========================================================================== */

  // Shared: a vintage film camera made of parts (body, lens, dial, viewfinder).
  // `explode` 0..1 pulls the parts apart along their own axes.
  function cameraSDF(m, explode) {
    const e = explode;
    return function (x, y, z) {
      // rotate into object space
      const X = m[0] * x + m[3] * y + m[6] * z;
      const Y = m[1] * x + m[4] * y + m[7] * z;
      const Z = m[2] * x + m[5] * y + m[8] * z;
      // body
      let d = sdRoundBox(X, Y, Z, 0.95, 0.55, 0.32, 0.09);
      // grip on the right
      d = Math.min(d, sdRoundBox(X - 0.78, Y + 0.02 - e * 0.0, Z + 0.1 + e * 0.35, 0.18, 0.5, 0.12, 0.08));
      // lens barrel (front, -Z) — exploded forward
      const lz = Z + 0.5 + e * 0.7;
      d = Math.min(d, sdCylZ(X + 0.05, Y + 0.02, lz, 0.38, 0.2));
      d = Math.min(d, sdCylZ(X + 0.05, Y + 0.02, lz + 0.25, 0.32, 0.07));
      // lens front ring (hollow look)
      d = Math.max(d, -sdCylZ(X + 0.05, Y + 0.02, lz + 0.34, 0.22, 0.08));
      // top dial — exploded up
      const dy = Y - 0.66 - e * 0.55;
      d = Math.min(d, sdCylY(X - 0.55, dy, Z, 0.17, 0.09));
      // viewfinder hump — exploded up-left
      d = Math.min(d, sdRoundBox(X + 0.4 + e * 0.15, Y - 0.66 - e * 0.35, Z, 0.24, 0.13, 0.22, 0.05));
      // shutter button
      d = Math.min(d, sdCylY(X - 0.18, Y - 0.6 - e * 0.85, Z, 0.07, 0.06));
      return d;
    };
  }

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

  const SCENES = {
    /* Hero: rotating dithered camera floating over a wave field */
    camera: raymarchScene((t) => {
      const m = rotMat(t * 0.45 + 0.6, -0.32 + Math.sin(t * 0.3) * 0.08);
      return {
        sdf: cameraSDF(m, 0),
        radius: 1.55,
        bg: null,
      };
    }, { camZ: 3.3, focal: 2.0 }),

    /* 03 Separate parts: the same camera, exploding and re-assembling */
    exploded: raymarchScene((t) => {
      const m = rotMat(0.75 + Math.sin(t * 0.25) * 0.35, -0.38);
      const ex = smooth(0.15, 0.85, 0.5 + 0.5 * Math.sin(t * 0.7));
      return { sdf: cameraSDF(m, ex), radius: 2.0 };
    }, { camZ: 3.9, focal: 2.1 }),

    /* 01 Clean topology: a CSG cube with real through-holes */
    topology: raymarchScene((t) => {
      const m = rotMat(t * 0.35 + 0.4, -0.5 + Math.sin(t * 0.4) * 0.12);
      return {
        radius: 1.45,
        sdf(x, y, z) {
          const X = m[0] * x + m[3] * y + m[6] * z;
          const Y = m[1] * x + m[4] * y + m[7] * z;
          const Z = m[2] * x + m[5] * y + m[8] * z;
          let d = sdRoundBox(X, Y, Z, 0.72, 0.72, 0.72, 0.06);
          d = Math.max(d, -sdSphere(X, Y, Z, 0.9)); // hollow interior
          d = Math.max(d, -sdCylZ(X, Y, Z, 0.42, 1.0));
          d = Math.max(d, -sdCylX(X, Y, Z, 0.42, 1.0));
          d = Math.max(d, -sdCylY(X, Y, Z, 0.42, 1.0));
          return d;
        },
      };
    }, { camZ: 4.0, focal: 2.0 }),

    /* Card: single rotating torus */
    torus: raymarchScene((t) => {
      const m = rotMat(t * 0.6, 0.9 + Math.sin(t * 0.5) * 0.3);
      return {
        radius: 1.25,
        sdf(x, y, z) {
          const X = m[0] * x + m[3] * y + m[6] * z;
          const Y = m[1] * x + m[4] * y + m[7] * z;
          const Z = m[2] * x + m[5] * y + m[8] * z;
          return sdTorus(X, Y, Z, 0.78, 0.3);
        },
      };
    }, { camZ: 4.2, focal: 2.4 }),

    /* Card: asset pack — a small coordinated set of primitives */
    pack: raymarchScene((t) => {
      const m = rotMat(t * 0.4 + 0.5, -0.55);
      const bob = Math.sin(t * 1.2) * 0.05;
      return {
        radius: 1.7,
        sdf(x, y, z) {
          const X = m[0] * x + m[3] * y + m[6] * z;
          const Y = m[1] * x + m[4] * y + m[7] * z;
          const Z = m[2] * x + m[5] * y + m[8] * z;
          let d = sdRoundBox(X + 0.7, Y + 0.25, Z, 0.32, 0.32, 0.32, 0.04);
          d = Math.min(d, sdSphere(X - 0.1, Y + 0.3 - bob, Z + 0.5, 0.3));
          d = Math.min(d, sdCylY(X - 0.7, Y + 0.12, Z - 0.1, 0.24, 0.45));
          d = Math.min(d, sdRoundBox(X, Y + 0.62, Z, 1.25, 0.04, 0.9, 0.02)); // ground plate
          return d;
        },
      };
    }, { camZ: 3.6, focal: 2.2 }),

    /* Card: material ball with a striped PBR-ish pattern */
    material: raymarchScene((t) => {
      const m = rotMat(t * 0.5, -0.25);
      return {
        radius: 1.05,
        sdf: (x, y, z) => sdSphere(x, y, z, 0.95),
        shade(px, py, pz, nx, ny, nz, val) {
          const X = m[0] * px + m[3] * py + m[6] * pz;
          const Y = m[1] * px + m[4] * py + m[7] * pz;
          const Z = m[2] * px + m[5] * py + m[8] * pz;
          const a = Math.atan2(Z, X);
          const checker = (Math.floor(a * 3.2) + Math.floor(Y * 5)) & 1;
          return val * (checker ? 1.0 : 0.45);
        },
      };
    }, { camZ: 3.6, focal: 2.2 }),

    /* Card + section: perspective terrain (3D Worlds) */
    terrain(buf, cols, rows, t) {
      buf.fill(0);
      // Heightfield contour lines, drawn near → far. `ybuf` tracks the
      // highest point drawn in each column so nearer ridges hide farther ones.
      const lines = 34;
      const ybuf = new Float32Array(cols).fill(rows);
      for (let k = 0; k < lines; k++) {
        const depth = 1 - k / lines; // 1 near .. 0 far
        const z = 1 + k * 0.35;
        const horizon = rows * 0.28;
        for (let i = 0; i < cols; i++) {
          const x = (i / cols - 0.5) * z * 2.2;
          const h = fbm(x * 0.9 + 10, z * 0.9 - t * 0.6) * 1.4;
          const sy = horizon + (rows * 0.9) / z - h * (rows * 0.45) / z;
          const y = Math.round(sy);
          if (y >= 0 && y < rows && y < ybuf[i]) {
            const b = 0.25 + 0.75 * depth;
            buf[y * cols + i] = Math.max(buf[y * cols + i], b);
            ybuf[i] = y;
          }
        }
      }
    },

    /* Card: audio / video — dithered waveform bars */
    media(buf, cols, rows, t) {
      const mid = rows / 2;
      for (let i = 0; i < cols; i++) {
        const x = i / cols;
        const env = Math.sin(x * Math.PI);
        const a = (0.35 + 0.65 * fbm(x * 6 + t * 0.8, t * 0.3)) * env;
        const h = a * rows * 0.42;
        for (let j = 0; j < rows; j++) {
          const d = Math.abs(j - mid);
          buf[j * cols + i] = d < h ? 0.35 + 0.65 * (1 - d / (h + 1)) : 0;
        }
      }
    },

    /* Full-bleed silk wave (hero backdrop / CTA) */
    wave(buf, cols, rows, t) {
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) buf[j * cols + i] = waveValue(i, j, cols, rows, t, 0.62);
    },

    /* Dim wave — for behind content */
    waveDim(buf, cols, rows, t) {
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) buf[j * cols + i] = waveValue(i, j, cols, rows, t * 0.8, 0.32);
    },

    /* 02 True to scale: a radial gradient "sphere" sweep + measurement grid */
    scale(buf, cols, rows, t) {
      const cx = cols * 0.5, cy = rows * 0.52;
      const R = Math.min(cols, rows) * 0.34;
      const lx = Math.cos(t * 0.5) * 0.6, ly = -0.55;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = (i - cx) / R, y = (j - cy) / R;
          const r2 = x * x + y * y;
          let v = 0;
          if (r2 < 1) {
            const z = Math.sqrt(1 - r2);
            v = 0.05 + 0.9 * Math.max(x * lx + y * ly + z * 0.6, 0);
          } else {
            // floor shadow
            const sx = (i - cx) / (R * 1.1), sy = (j - (cy + R * 1.02)) / (R * 0.16);
            const s = sx * sx + sy * sy;
            if (s < 1) v = 0.12 * (1 - s);
          }
          buf[j * cols + i] = v;
        }
      }
    },

    /* Agent field: orbiting dots around a core (MCP) */
    orbit(buf, cols, rows, t) {
      const cx = cols / 2, cy = rows / 2;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = i - cx, y = (j - cy) * 1.0;
          const r = Math.sqrt(x * x + y * y);
          const a = Math.atan2(y, x);
          const ring = Math.max(0, 1 - Math.abs(((r + t * 6) % 18) - 9) / 1.2);
          const core = Math.max(0, 1 - r / (rows * 0.18));
          const arm = 0.5 + 0.5 * Math.sin(a * 6 - t * 1.2 + r * 0.05);
          buf[j * cols + i] = Math.max(core * 1.1, ring * arm * 0.55 * Math.max(0, 1 - r / (cols * 0.55)));
        }
      }
    },

    /* Noise grain — used for subtle panel textures */
    grain(buf, cols, rows, t) {
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++)
          buf[j * cols + i] = Math.max(0, fbm(i * 0.035 + t * 0.05, j * 0.035) - 0.52) * 0.6;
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
