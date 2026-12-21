# Mint — GLB Comparator & Topology Diff Studio

A 100% client-side, zero-upload split-screen 3D `.glb` comparator and topology diff studio styled in the [Mint v3](https://mint-v3.netlify.app/) design system.

- **Live Demo:** https://mint-glb-comparator.netlify.app
- **Production Integration Guide (for Team & AI Agents):** [INTEGRATION.md](./INTEGRATION.md)
- **Agent Architecture & Guardrails:** [AGENTS.md](./AGENTS.md)

## Features

- **Single-Canvas Synchronized Split-Screen (`three`):** One `THREE.WebGLRenderer`, one shared `PerspectiveCamera` + `OrbitControls`, and one local `RoomEnvironment` PMREM texture rendering `sceneA` and `sceneB` via `setViewport()` + `setScissorTest(true)` for zero camera-sync drift.
- **Built-in Procedural Demo Pair:** Loads `Clean_Topology.glb` (6 named meshes: `Base`, `Frame`, `Lid`, `Latch_L`, `Latch_R`, `Core`; 820 triangles; 3 PBR materials) side by side with `Melted_Blob.glb` (single dense 18,252-triangle noisy mesh) immediately on startup.
- **Dual Drop Zones & Scale Modes:** Drag and drop `.glb` files onto the left or right pane (or drop/select two files at once). Toggle between **True Scale (1:1)** real-world meters and **Normalized Fit** (`1.0m` max dimension), with automatic floor-snapping (`Y = 0`) and `Box3` centering.
- **Topology Inspection Modes:** Switch between **PBR**, **Clay**, and **Normals** (`1` / `2` / `3`) while toggling an independent zero-z-fighting **Wireframe Overlay** (`W`). Original PBR materials are preserved in a `WeakMap`.
- **Metric Diff Bar:** Real-time comparison of triangles, named parts/meshes (with expandable parts inspector), materials, real-world dimensions (`W × H × D` in meters), and file size.
- **1600 × 900 PNG Comparison Card Export:** Client-side offscreen Canvas compositor with editable model labels, active shading/scale tags, per-side metrics strip, and `Compared with Mint.gg` watermark.
- **First-Visit Welcome Guide:** Mint-styled onboarding modal with direct `Upload .GLB` action and `?` header trigger to reopen anytime.

## Local Development & QA

```bash
npm install                # Install dependencies
npm run dev                # Start local dev server
npm run build              # Typecheck + production bundle (dist/)
npm test                   # Run 16 Vitest unit tests
npm run generate:fixtures  # Regenerate binary .glb fixtures in tests/fixtures/
npm run test:e2e           # Run full Playwright WebGL, visual, PNG, & memory-leak QA suite
```

## Handing Off / Adding to `mint.gg`

If you or your AI coding agent are integrating this studio into the production `mint.gg` app, start with **[INTEGRATION.md](./INTEGRATION.md)** (includes a ready-to-paste AI agent migration prompt, exact files to copy, SSR/CORS/CSS gotchas, and a snippet for loading remote `.glb` URLs) and **[AGENTS.md](./AGENTS.md)** (lists the non-negotiable WebGL invariants).
