# AGENTS.md — Mint GLB Comparator & Topology Diff

Guide for AI coding agents working on or porting this repository into production **mint.gg**.
For full integration steps and a ready-to-paste migration prompt, see [INTEGRATION.md](./INTEGRATION.md).

## Commands

```bash
npm install                # Install dependencies
npm run dev                # Local Vite dev server (exposes window.__glbDiffDebug)
npm run build              # TypeScript check (tsc -b) + Vite production build (strips debug hook)
npm test                   # Vitest unit suite (16 tests in tests/unit/comparator.test.ts)
npm run generate:fixtures  # Regenerates binary GLB test fixtures in tests/fixtures/
npm run test:e2e           # Full Playwright WebGL, visual, PNG export, & memory-leak QA suite
```

## Architecture Overview

- **Single-Canvas Split-Screen (`src/engine/SplitViewportEngine.ts`):**
  One `THREE.WebGLRenderer`, one shared `PerspectiveCamera` + `OrbitControls` (attached directly to the `<canvas>` so floating overlays never lose pointer events), and one shared local `RoomEnvironment` PMREM texture rendering `sceneA` (left half) and `sceneB` (right half) via `setViewport()` + `setScissorTest(true)`.
- **Procedural Demo Pair (`src/engine/demoModels.ts`):**
  Zero external network assets. Loads `Clean_Topology.glb` (6 named meshes, 820 tris, 3 PBR materials) vs. `Melted_Blob.glb` (1 dense 18,252-tri noisy mesh, 1 material) on startup.
- **Pure Helpers (`src/engine/modelUtils.ts`, `src/engine/metricDiff.ts`):**
  Framework-agnostic `Box3` horizontal centering & floor-snapping (`minY = 0`), triangle/part/material counting, scale normalization (`1.0m` max), recursive WebGL disposal, and metric delta badges.
- **Client-Side PNG Card (`src/utils/exportComparisonCard.ts`):**
  Offscreen 2D Canvas compositor rendering a `1600×900` `glb-comparison.png` directly from `engine.captureCanvasForExport()`.

## Non-Negotiable Invariants (Do Not Break)

1. **Aspect Ratio on Split Panes:** Always compute `camera.aspect = (width / 2) / height` in `ResizeObserver` and call `camera.updateProjectionMatrix()`.
2. **Wireframe Zero Z-Fighting:** WebGL applies `glPolygonOffset` **only** to filled polygons (`GL_POLYGON_OFFSET_FILL`), never to `GL_LINES`. Keep positive `polygonOffset` (`factor = 1.5, units = 2`) on the **underlying solid materials** while wireframe overlay is enabled (saving/restoring original values via `polygonOffsetBackups` `WeakMap`), and render the wireframe on a lightweight child overlay mesh tagged `userData.__mintWireframeOverlay = true` (excluded from raycasts and stats). Never flip `material.wireframe = true` on the base material.
3. **Material Preservation:** Always store source PBR materials in `originalMaterials` `WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>` before applying Clay or Normals overrides so switching back to PBR restores exact original references.
4. **Reset Camera Inertia Flush:** Inside `frameCamera()` and `setDebugCamera()`, temporarily set `enableDamping = false; autoRotate = false; controls.update()` **before** assigning the new `camera.position` and `controls.target`, then call `controls.update()` again and restore flags. Otherwise accumulated `OrbitControls` `_sphericalDelta` damping rotates the reset camera off-target.
5. **Leak-Free Slot Swaps:** Always call `disposeObject3D()` on the previous slot root before installing a new model, skipping `sharedMaterials` (`clayMaterial`, `normalsMaterial`, wireframe materials). Keep `renderer.info.memory` flat across swaps (`Δgeometries === 0`, `Δtextures === 0`).
6. **Non-Destructive Error Handling:** Validate file extension, binary `glTF` magic header (`0x46546c67`), parse success, and `hasMesh === true` **before** calling `installObjectIntoSlot()` so invalid drops never wipe the currently loaded model.
7. **Dev-Only Debug Hook:** Keep `window.__glbDiffDebug` strictly gated behind `import.meta.env.DEV` (or `process.env.NODE_ENV === 'development'` in Next.js) and verify it does not appear in production build artifacts.
8. **Mint v3 Design System:** Dark monochrome surfaces (`#090909` ink, `#0d0d0d` panel, `#111111` raised, `#212121` hairlines), Geist + Geist Mono typography, pill buttons (`btn-primary` white pill for the single main CTA), and Mint red `#f2412e` reserved strictly for the pixel `m` logo mark tile.
