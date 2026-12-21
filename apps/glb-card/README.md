# GLB Card — Mint.gg Holo 3D Collectible Card Maker

**Live Demo:** https://mint-glb-card.netlify.app  
**Design Reference:** [mint-v3](https://mint-v3.netlify.app/) (`salsazakaria/mint-v3`)  
**Team & AI Agent Handoff Guide:** See [`AGENTS.md`](./AGENTS.md) for architecture, module boundaries, and step-by-step instructions to integrate this studio into the `mint.gg` production app.

---

A browser-only, zero-upload 3D collectible card studio styled in the Mint v3 design system. Frame any `.glb` model inside an interactive **5:7** trading card with pointer-driven 3D tilt, holographic & lenticular prism effects, customizable or auto-populated geometry stats, and three client-side exports.

## Highlights

- **100% Client-Side & Zero External Dependencies:** Studio IBL runs locally via `THREE.RoomEnvironment` + `PMREMGenerator`, and Geist / Geist Mono fonts are bundled locally via `@fontsource-variable`. No external HDRIs, CDNs, or server uploads.
- **Built-in Procedural Demo Model (`Demo_Aegis_Core.glb`):** Multi-part PBR showcase (`Base_Pedestal`, `Ring_Outer`, `Ring_Inner`, `Core_Crystal`, `Fin_Left`, `Fin_Right`) loaded immediately on cold start.
- **Drag-and-Drop `.GLB` Auto-Framing:** Parses binary `.glb` files via `GLTFLoader.parseAsync`, recursively disposes previous GPU geometries/materials/textures, auto-frames tiny (`0.05m`) to huge (`15m+`) assets with `Box3`, and extracts real `TRIS`, `PARTS`, and `SIZE` stats.
- **6 Rarity & Frame Presets:** `Lenticular` (default — vertical micro-lens ribbing, tilt-driven pixel-mosaic aurora shift, diagonal prismatic beam), `Mint Edition`, `Ultra`, `Holo`, `Rare`, and `Common`.
- **5 Dark Procedural Backdrops:** `Obsidian Studio`, `Solar Gold`, `Cyber Grid`, `Deep Cosmos`, and `Mint Frost`.
- **Interactive Stage Controls:** Pointer-driven 3D tilt (`±16°`, frame-rate-independent damping) with inner 3D parallax, `Auto-Sway` (`prefers-reduced-motion` aware), `Model Orbit` (`OrbitControls` cleanly decoupled from card tilt), `Foil Sheen`, and `Reset View`.
- **Pure 2D Canvas Compositor Exports (No `html2canvas`):**
  - **Export PNG** (`1000 × 1400`, 5:7 portrait)
  - **WebM Loop** (`750 × 1050` @ 30fps, ~3.5s seamless tilt + 360° spin loop with 2-phase pre-capture and `vp9` → `vp8` → `webm` codec fallback)
  - **Standalone Holo HTML** (offline single-file interactive card with embedded PNG data URI, pointer/touch tilt, live foil/lenticular sheen, and strict `escapeHtml()` XSS protection)

## Local Development & QA

```bash
npm install
npm run dev       # Start local dev server
npm test          # Run Vitest unit tests (cardPresets, tilt, formatting, XSS)
npm run build     # Type-check & production build (strips dev-only __glbCardDebug)
```

To run the full autonomous Playwright E2E, export, error-handling, responsive, and 10-swap GPU memory leak suite against a running dev server:

```bash
# Terminal 1
npm run dev -- --port 5179 --strictPort

# Terminal 2
QA_DEV_URL=http://localhost:5179/ node tests/runQa.mjs
```

## Integrating into `mint.gg` Production

If you (or an AI coding agent) are integrating this app into the main `mint.gg` web application (e.g., as a `/card` route or a *"Create Collectible Card"* action on generated 3D models), read **[`AGENTS.md`](./AGENTS.md)** first. It documents every pure utility, imperative ref hook, theming token, Draco/Meshopt production option, and integration checklist.
