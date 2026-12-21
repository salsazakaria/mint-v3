# Mint · GLB-to-Code Inspector

A browser-based GLB inspector for **Three.js** and **React Three Fiber (R3F)** developers, styled with the [Mint Design System](https://mint-v3.netlify.app/).

**Live Preview:** https://mint-glb-to-code.netlify.app

> **Integrating into `mint.gg`?** See **[HANDOFF.md](./HANDOFF.md)** for the complete production handoff guide — including a copy-paste prompt for AI coding agents (Antigravity, Claude Code, Cursor, Codex), module map, asset/CSP checklist, and headless reuse examples.

---

## Features

- **Zero External Network Dependencies** — Parses `.glb` binaries locally via `GLTFLoader.parse()` with bundled local **Draco** (`/decoders/draco/`) and **Meshopt** decoders, `RoomEnvironment` studio lighting, local Geist / Geist Mono fonts, and a procedural multi-part demo model.
- **3-Pane IDE Layout**
  - **Left Pane — Scene Hierarchy & Materials:** Collapsible node tree with search/filter, real-time `object.visible` eye toggles, material badges, and a unique PBR materials list with color swatches and metalness/roughness readouts.
  - **Center Pane — Interactive 3D Viewport:** Vanilla Three.js viewport with `OrbitControls`, bounding-sphere auto-framing across `0.1m`–`12m+` scales, drag-filtered raycast click selection, wireframe & 1m grid toggles, auto-rotate, and 3 studio lighting presets (`Studio`, `Soft`, `High Contrast`).
  - **Right Pane — Live Code Generator:** Resizable code panel with Mint sliding tabs (`R3F (TSX)`, `Vanilla Three.js`, `Node Map (JSON)`), toggles for `TypeScript`, `Shadows`, and `Interactive` pointer handlers, monochrome syntax highlighting that auto-scrolls to the selected mesh, and one-click Copy / Download.
- **Safe Code Generation** — Sanitizes node/material identifiers with spaces, hyphens, or leading numbers (`nodes['Front-Door']`), omits default `[0,0,0]` / `[1,1,1]` transforms, and documents unnamed GLB meshes deterministically.
- **First-Visit Quick Guide** — Cohesive Mint welcome dialog on first visit (dismissal persisted in `localStorage`, reopenable anytime via `?` in the header).

## Tech Stack

- Vite + React + TypeScript
- Tailwind CSS v4 (Mint dark monochrome tokens)
- Vanilla `three` (`GLTFLoader`, `DRACOLoader`, `MeshoptDecoder`, `OrbitControls`, `RoomEnvironment`, `Box3`, `Raycaster`)
- `lucide-react`

## Local Development

```bash
npm install
npm run dev
```

## Testing & Verification

```bash
# Unit tests (codeGenerator.ts)
npm test

# Typecheck & production build
npm run build

# End-to-end Playwright QA suite (with dev server running on localhost:5173)
node scripts/run-qa-checks.mjs
```
