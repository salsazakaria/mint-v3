# Integrating GLB Comparator & Topology Diff into Mint.gg

This document is written for both **engineers and AI coding agents** (Claude Code, Cursor, Codex, Antigravity) porting this standalone studio into the production **mint.gg** application (e.g., at `/compare` or `/tools/glb-diff`).

- **Live Reference Demo:** https://mint-glb-comparator.netlify.app
- **Source Repository:** https://github.com/salsazakaria/mint-glb-comparator
- **Design System Alignment:** Built directly on the `mint-v3` design tokens (`#090909` ink, `#0d0d0d` panel, `#111111` raised, `#212121` hairlines, Geist / Geist Mono, `#f2412e` logo mark tile only).

---

## 1. Ready-to-Paste AI Agent Prompt

Paste this prompt into your AI coding agent inside the production `mint.gg` repository:

```text
Integrate the Mint GLB Comparator & Topology Diff studio from https://github.com/salsazakaria/mint-glb-comparator into our production mint.gg app at route `/compare`.

First read `AGENTS.md` and `INTEGRATION.md` from that repository and follow every architectural invariant and integration gotcha:
1. Copy `src/engine/`, `src/types/comparator.ts`, `src/utils/exportComparisonCard.ts`, and `src/components/{MetricDiffBar,MintLogo,SplitViewport,Toast,TopHeader,WelcomeModal}.tsx` into a dedicated feature module (e.g. `src/features/glb-diff/`).
2. Do NOT copy the standalone `html, body, #root { overflow: hidden }` rules from `src/index.css` globally—scope the component CSS classes and keep the studio container sized to `h-full w-full` (or `h-[calc(100dvh-72px)]` beneath our existing 72px Mint nav).
3. If our app uses SSR (Next.js / Astro / Remix), mark the studio boundary `'use client'` and/or load it client-only (`ssr: false`) since Three.js uses WebGL and `ResizeObserver`.
4. Ensure `three` (`^0.176.0`) and `lucide-react` are installed; reuse our existing Geist / Geist Mono fonts and Tailwind v4 `@theme` tokens instead of duplicating `@fontsource-variable/*`.
5. Keep all WebGL invariants intact (single-canvas `setScissorTest`, `camera.aspect = (w/2)/h`, positive `polygonOffset` on filled surfaces when wireframe is active, `OrbitControls` damping flush before camera reset, `WeakMap` original material restoration, `disposeObject3D` cleanup, and dev-only `window.__glbDiffDebug`).
6. Port `tests/unit/comparator.test.ts` and verify our typecheck, unit tests, and production build pass with zero errors.
```

---

## 2. Choose Your Integration Path

### Option A — Native Route / Feature Module (Recommended for `mint.gg`)
Embed directly inside the `mint.gg` React app (e.g., `/compare` or inside a modal/drawer comparing two generation revisions):
- Shares Mint's existing auth, navigation, analytics, and asset URLs.
- Enables direct deep-links like `/compare?a=<assetId>&b=<assetId>`.
- Zero iframe resize/download restrictions.

### Option B — Standalone Micro-Frontend / Subdomain
Host this repo as-is on `diff.mint.gg` or `compare.mint.gg` (already configured in `netlify.toml`) and link from Mint's navigation or embed via `<iframe>` with `allow="clipboard-write"`.

---

## 3. Exact Files to Port (Option A)

Copy these self-contained modules into your `mint.gg` codebase (e.g. `src/features/glb-diff/`):

```text
src/
├── types/comparator.ts              # All TypeScript interfaces + DEV debug API types
├── engine/
│   ├── SplitViewportEngine.ts       # Framework-agnostic Three.js split-screen engine
│   ├── demoModels.ts                # Procedural Clean_Topology vs. Melted_Blob demo pair
│   ├── modelUtils.ts                # Box3 floor-snap, stats, scaling, WebGL disposal
│   └── metricDiff.ts                # Pure ratioBadge & dimensionDelta helpers
├── utils/
│   └── exportComparisonCard.ts      # Offscreen 2D Canvas 1600×900 PNG card compositor
└── components/
    ├── TopHeader.tsx                # Shading segmented toggle, Wireframe, Demo, Export PNG, ? guide
    ├── SplitViewport.tsx            # Single canvas, drop zones, editable pills, floating dock
    ├── MetricDiffBar.tsx            # Collapsible 5-column Topology Diff bar
    ├── WelcomeModal.tsx             # First-visit onboarding card + Upload .GLB action
    ├── Toast.tsx                    # Dismissible dark Mint notification stack
    └── MintLogo.tsx                 # Pixel "m" tile + wordmark SVGs (swap with prod MintLogo if present)
```

Use `src/App.tsx` as the reference container component (`GlbDiffStudio.tsx`) that wires state, keyboard shortcuts (`1–3`, `W`, `G`, `R`), and engine lifecycle.

---

## 4. Dependencies & Bundle Size

### Required Runtime Dependencies
```json
{
  "three": "^0.176.0",
  "lucide-react": "^0.511.0"
}
```
Dev types:
```json
{
  "@types/three": "^0.176.0"
}
```

### Fonts & Tailwind Tokens
- **Fonts:** This standalone repo bundles `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` so it has zero external network requests. If `mint.gg` already loads `Geist` and `Geist Mono`, **skip installing `@fontsource-variable/*`** and map `--font-sans` / `--font-mono` to your existing font variables.
- **Tailwind v4 Tokens:** All color tokens in `src/index.css` (`ink`, `panel`, `raised`, `field`, `control`, `control-hover`, `line`, `line-control`, `line-strong`, `line-hover`, `light`, `muted`, `dim`, `mint`) match `mint-v3/tokens.json`. Merge any missing tokens into your app's `@theme` block rather than duplicating `@import "tailwindcss"`.
- **Code Splitting:** Three.js + `GLTFLoader` + `RoomEnvironment` add ~240 KB gzipped. Lazy-load the `/compare` route (`React.lazy` or `next/dynamic(..., { ssr: false })`) so it never affects landing-page bundle size.

---

## 5. Production Integration Gotchas (Important)

### 1. Do NOT Copy Global `overflow: hidden` Styles
In `src/index.css`, lines 31–40 set `html, body, #root { height: 100%; overflow: hidden; }` for the standalone viewport app.
- **In `mint.gg`:** Omit those global rules! Keep only the `.btn`, `.seg`, `.seg-btn`, `.glass-pill`, `.corner-frame`, and `.mint-modal-*` component classes (or prefix them `.glb-*` if any class names collide with existing Mint CSS).
- Change the root container in `App.tsx` from `h-screen w-screen` to `h-full w-full` (or `h-[calc(100dvh-72px)]` if mounted beneath Mint's 72px header).

### 2. SSR / Next.js Compatibility
`SplitViewportEngine` requires `WebGLRenderingContext`, `ResizeObserver`, and `window.devicePixelRatio`.
- Mark the wrapper component `'use client'` and mount with `dynamic(() => import('./GlbDiffStudio'), { ssr: false })`.
- `WelcomeModal` reads `window.localStorage`—if SSR-rendered before hydration, initialize `welcomeOpen` to `false` and open inside a `useEffect` to prevent hydration mismatches.

### 3. Loading Remote `.glb` URLs from Mint's Asset Library / CDN
Right now `SplitViewportEngine` supports local `File` drops (`loadGLBFile(slotId, file)`). To compare two Mint-generated models by URL (e.g., `/compare?a=https://.../v1.glb&b=https://.../v2.glb`), add this method to `SplitViewportEngine.ts`:

```ts
public async loadGLBUrl(slotId: SlotId, url: string): Promise<ModelStats> {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Failed to fetch model (${res.status} ${res.statusText})`)
  }
  const buffer = await res.arrayBuffer()
  const gltf = await this.gltfLoader.parseAsync(buffer, '')
  let hasMesh = false
  gltf.scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) hasMesh = true
  })
  if (!hasMesh) {
    disposeObject3D(gltf.scene)
    throw new Error('Remote GLB contains no mesh geometry.')
  }
  const stats = this.installObjectIntoSlot(slotId, gltf.scene, buffer.byteLength, false)
  this.frameCamera()
  this.renderFrame()
  return stats
}
```
> **CORS note:** Make sure your R2 / S3 / CDN bucket sends `Access-Control-Allow-Origin` headers for `mint.gg` so `fetch(url)` and `canvas.toBlob()` (PNG export) never taint the canvas.

### 4. Optional Draco / Meshopt Compressed GLB Support
Standard uncompressed and KHR-textured `.glb` files work out of the box. If Mint production assets use Draco or Meshopt compression, attach `DRACOLoader` / `MeshoptDecoder` to `this.gltfLoader` in `SplitViewportEngine`'s constructor:
```ts
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const draco = new DRACOLoader()
draco.setDecoderPath('/draco/') // host decoder wasm locally to keep zero external deps
this.gltfLoader.setDRACOLoader(draco)
this.gltfLoader.setMeshoptDecoder(MeshoptDecoder)
```

### 5. Dev-Only Debug Hook & StrictMode Safety
- `window.__glbDiffDebug` is strictly gated behind `if (import.meta.env.DEV)` (for Next.js/webpack, replace with `process.env.NODE_ENV === 'development'`). Always verify it is tree-shaken out of production bundles.
- `SplitViewportEngine` is already React 19 `<StrictMode>` safe: `dispose()` cancels `requestAnimationFrame`, disconnects `ResizeObserver`, disposes `OrbitControls`, `RoomEnvironment` PMREM target, grids, geometries, materials, textures, and `WebGLRenderer`.

---

## 6. Verification Checklist After Integrating

Run these checks once integrated into `mint.gg`:
1. **Unit tests:** Port and run `tests/unit/comparator.test.ts` (16 tests covering stats, `Box3` floor snap, scale factors, formatting, and diff deltas).
2. **Visual & WebGL QA:** Run `tests/e2e/qa-suite.mjs` against your new route (update `BASE_URL` to your `/compare` route) to verify:
   - Zero console / WebGL errors
   - Floor snap (`minY ≈ 0`) and `camera.aspect === (width / 2) / height` (sphere pixel ratio `≈ 1.000`)
   - Shading round-trip (`PBR → Clay → Normals → PBR`) restores original `WeakMap` materials
   - Wireframe overlay has zero z-fighting up close
   - `Export PNG Card` outputs a non-blank `1600×900` PNG
   - 10 alternating model swaps show `Δgeometries === 0` and `Δtextures === 0`
