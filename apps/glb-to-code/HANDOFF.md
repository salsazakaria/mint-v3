# Handoff Guide — Integrating GLB-to-Code Inspector into `mint.gg`

This document is written for **both engineers and AI coding agents** (Antigravity, Claude Code, Cursor, Codex) to integrate the **Mint GLB-to-Code Inspector** cleanly into the production `mint.gg` application.

- **Reference Repo:** https://github.com/salsazakaria/mint-glb-to-code
- **Live Preview:** https://mint-glb-to-code.netlify.app
- **Design System:** Matches `mint-v3` (`ink #090909`, `panel #0d0d0d`, `line #212121`, Geist / Geist Mono, Mint `#f2412e` tile only).

---

## 1. Quick Prompt for Your AI Coding Agent

Paste this into your AI agent inside the `mint.gg` repository after pulling or referencing this repo:

```text
Integrate the Mint GLB-to-Code Inspector from github.com/salsazakaria/mint-glb-to-code
into our production mint.gg app at route `/tools/glb-to-code` (or our target route).

Read HANDOFF.md in that repo first and follow every integration rule:
1. Keep the Three.js viewport strictly client-only (no SSR).
2. Copy `public/decoders/draco/*` so `/decoders/draco/` is served from our own origin (no external CDN).
3. Scope the full-viewport `overflow: hidden` layout to this route only — do NOT apply global `html, body { overflow: hidden }` across mint.gg.
4. Reuse mint.gg's existing Geist fonts and `@theme` tokens where already defined instead of duplicating them.
5. Verify with `npm run build` and confirm Draco GLB decoding, 3D selection, code copy/download, and zero memory leaks on model swap.
```

---

## 2. Repository Architecture & File Map

Everything is cleanly split between **framework-agnostic Three.js/code-gen logic** and **React UI components**:

| Path | Role | Framework Coupling |
| --- | --- | --- |
| `src/types/scene.ts` | Serializable TypeScript contracts (`ParsedScene`, `SceneNode`, `MaterialInfo`, `CodeGenOptions`, `GeneratedCodeResult`) | Pure TS |
| `src/three/sceneParser.ts` | Walks any `THREE.Object3D` to extract scene graph, fallback names for unnamed meshes, unique PBR materials, triangle count, `Box3` meter dimensions, and `disposeObject3D()` GPU cleanup | Vanilla `three` only |
| `src/three/demoModel.ts` | Procedural **Modern Architect Desk Lamp** (`~0.47m`, 6 named meshes, 3 PBR materials) loaded on startup with zero network calls | Vanilla `three` only |
| `src/utils/codeGenerator.ts` | Pure code generator for **R3F (`.tsx`/`.jsx`)**, **Vanilla Three.js (`.ts`/`.js`)**, and **Node Map (`.json`)** with identifier sanitization (`nodes['Front-Door']`), non-default transform emission, and per-mesh line ranges | Pure TS (zero DOM/React) |
| `src/utils/syntaxHighlight.ts` | Zero-dependency monochrome syntax tokenizer styled strictly in Mint's white/grey tonal scale | Pure TS |
| `src/components/Viewport3D.tsx` | Vanilla Three.js canvas (`WebGLRenderer`, `OrbitControls`, `RoomEnvironment`, local `DRACOLoader` + `MeshoptDecoder`, bounding-sphere auto-framing, `Raycaster` drag-filtered selection, `ResizeObserver`, toolbar, drag-and-drop) | React + `three` |
| `src/components/HierarchyPanel.tsx` | Left pane: searchable collapsible scene tree, real-time `object.visible` toggles, and unique materials list with color swatches + M/R readouts | React |
| `src/components/CodePanel.tsx` | Right resizable pane: Mint sliding segmented tabs, `TypeScript`/`Shadows`/`Interactive` pills, line-numbered code preview with selected-mesh highlight + auto-scroll, Copy & Download | React |
| `src/components/TopHeader.tsx` | Compact `h-12` IDE bar: Mint logo, active filename pill, `Upload .GLB`, `Load demo model`, live stats (`tris · meshes · mats · W × H × D m`), and `?` quick-guide trigger | React |
| `src/components/WelcomeDialog.tsx` | Mint `SignInDialog`-style first-visit guide modal (persists dismissal in `localStorage` key `mint_glb_welcome_seen`) | React |
| `src/components/MintLogo.tsx` | Exact Mint pixel `m` tile (`#f2412e`) + pixel wordmark SVG | React |
| `public/decoders/draco/*` | Local WebAssembly/JS Draco decoders (`draco_decoder.wasm`, `draco_wasm_wrapper.js`, `draco_decoder.js`) copied from `three` | Static assets |
| `public/fonts/*` | Local `Geist` (400/500/600) and `GeistMono` (400) `.woff2` files | Static assets |

---

## 3. Dependencies

Runtime dependencies required by the inspector:

```json
{
  "three": "^0.176.0",
  "lucide-react": "^0.511.0",
  "react": "^19.1.0",
  "react-dom": "^19.1.0"
}
```

Dev types: `@types/three`, `@types/react`, `@types/react-dom`.
Works with **React 18 or React 19** (no React-19-only APIs are used). Uses **Vanilla `three`** intentionally — do **not** wrap `Viewport3D` in `@react-three/fiber`.

---

## 4. Integration Options into `mint.gg`

### Option A — Mount as a Route in `mint.gg` (Recommended)

1. **Copy source modules** (`src/types/`, `src/three/`, `src/utils/`, `src/components/`) into your feature folder (e.g., `src/features/glb-inspector/`).
2. **Copy local Draco decoders** from `public/decoders/draco/` into `mint.gg`'s `public/decoders/draco/` (or adjust `dracoLoader.setDecoderPath(...)` in `Viewport3D.tsx` to your CDN/static base path).
3. **Keep client-only rendering:**
   - **Next.js App Router:** Add `'use client'` at the top of the page/wrapper or load with `dynamic(() => import(...), { ssr: false })`.
   - **Astro:** Mount with `<GlbInspector client:only="react" />`.
   - **Vite / SPA:** Import directly on your route component.
4. **Scope layout styles (CRITICAL):**
   - In this standalone repo, `src/index.css` sets `html, body, #root { height: 100%; width: 100%; overflow: hidden; }`.
   - When embedding inside `mint.gg`, **do NOT keep that global rule**. Instead, keep the root wrapper in `App.tsx` (`h-screen w-screen overflow-hidden flex flex-col` — or `h-[calc(100vh-72px)]` if rendering beneath `mint.gg`'s existing `72px` site navbar!).
5. **Deduplicate Mint CSS tokens & fonts:**
   - If `mint.gg` already defines `@theme` tokens (`ink`, `panel`, `raised`, `line`, `muted`, `dim`, `mint`) and loads `Geist` / `Geist Mono`, omit the duplicate `@font-face` and `@theme` blocks from `src/index.css` and only bring over the component utility classes (`.mint-chip`, `.mint-eyebrow`, `.mint-tag`, `.seg-track`, `.seg-thumb`, `.seg-btn`, `.mint-popover`, `.shadow-mint-tile`, `.mint-dialog-backdrop`, `.mint-dialog-card`, `.btn-chevron`).

### Option B — Connect Directly to Mint's 3D Generation Output ("Inspect Code" Button)

To open any model generated on `mint.gg` directly inside the inspector (instead of requiring manual upload):

1. Extend `LoadRequest` in `App.tsx` and `Viewport3D.tsx`:
   ```ts
   export interface LoadRequest {
     id: number;
     type: 'demo' | 'file' | 'url' | 'buffer';
     file?: File;
     url?: string;
     buffer?: ArrayBuffer;
     fileName?: string;
   }
   ```
2. In `Viewport3D.tsx`'s `loadRequest` effect, add a branch for `type === 'url'` (fetch as `ArrayBuffer` with auth/CORS headers and pass to `loader.parse(buffer, '', ...)`) or `type === 'buffer'` (pass directly to `loader.parse(...)`).
3. Pass the Mint asset URL via route query param (e.g., `/tools/glb-to-code?assetId=...`) or component prop (`<GlbInspector initialUrl={asset.glbUrl} initialFileName={asset.name} />`).
4. When opening from a Mint-generated asset, suppress the first-visit `WelcomeDialog` (pass `disableWelcomeModal` or seed `showWelcome = false`) so users jump straight into inspecting their model.

### Option C — Headless Reuse in Existing `mint.gg` 3D Viewer or Agent API

If `mint.gg` already renders a Three.js `THREE.Object3D` scene and you only want the **Code Generator + Hierarchy**:

```ts
import { parseThreeScene } from './three/sceneParser';
import { generateSceneCode } from './utils/codeGenerator';

// 1. Parse any loaded gltf.scene (works in browser or headless Three.js)
const parsed = parseThreeScene(gltf.scene, 'my-model.glb', false);

// 2. Generate R3F TSX, Vanilla Three.js, or AI-friendly Node Map JSON
const { code, extension, meshLineRanges } = generateSceneCode(parsed, {
  format: 'r3f',        // 'r3f' | 'three' | 'json'
  typescript: true,
  shadows: true,
  interactive: false,
  selectedMeshUuid: null,
});
```

---

## 5. Production Gotchas & Contracts

| Area | Requirement / Gotcha |
| --- | --- |
| **Draco / Meshopt Decoders** | `DRACOLoader` loads `/decoders/draco/draco_wasm_wrapper.js` and `/decoders/draco/draco_decoder.wasm` from same-origin `public/decoders/draco/`. `MeshoptDecoder` is bundled directly from `three`. Zero external CDN calls are made. |
| **Content-Security-Policy (CSP)** | If `mint.gg` enforces strict CSP headers, ensure `worker-src 'self' blob:` and `script-src 'self' 'wasm-unsafe-eval'` are permitted on the inspector route so Draco's WASM Web Worker can execute. |
| **GPU Memory Disposal** | Every model swap calls `disposeObject3D(prevModel)` in `src/three/sceneParser.ts` (disposing geometries, materials, and all attached `THREE.Texture` maps) and disposes `DRACOLoader`, `OrbitControls`, `RoomEnvironment` PMREM target, and `WebGLRenderer` on unmount. Verified at 0 geometry/texture growth across 10 consecutive model swaps. |
| **Camera Framing & Controls** | `frameObject()` computes exact bounding-sphere distance (`radius / sin(min(vFov, hFov) / 2) * 1.18`), adapts `near`/`far` planes to model scale (`0.1m` through `12m+`), and calls `controls.reset()` with damping paused to flush residual drag inertia. |
| **Dev Debug Hook** | `window.__glbInspectorDebug` in `Viewport3D.tsx` is strictly gated behind `if (import.meta.env.DEV)` and verified stripped from production `dist/`. If `mint.gg` uses Next.js/Webpack instead of Vite, replace `import.meta.env.DEV` with `process.env.NODE_ENV !== 'production'` (or remove the hook). |
| **Welcome Dialog State** | Stored in `localStorage` under `mint_glb_welcome_seen = '1'`. If `mint.gg` has a shared onboarding/prefs store, swap the key or connect it there. |
| **Tailwind v4 `@container`** | `Viewport3D.tsx` uses Tailwind v4 container queries (`@container`, `@[560px]:inline`) to collapse the floating toolbar cleanly at narrow widths (`900×700`). If `mint.gg` is on Tailwind v3, install `@tailwindcss/container-queries` or switch those breakpoints to standard responsive classes (`xl:inline`). |

---

## 6. Verification & QA Suite

Run all automated checks locally before merging into `mint.gg`:

```bash
# 1. Unit tests (identifier sanitization, unnamed meshes, R3F / Three.js / JSON)
npm test

# 2. Typecheck + production build
npm run build

# 3. Full 5-check Playwright E2E suite (requires dev server on http://localhost:5173)
#    Checks: multi-part GLB + meters, orbit drag vs click, 0.1m/12m scales & NDC bounds,
#    local Draco decoding with 0 external requests, 10-swap WebGL memory leak check,
#    and welcome dialog open/dismiss/reopen.
npm run dev -- --port 5173 --strictPort
node scripts/run-qa-checks.mjs
```

### Latest Verified Baseline
- **Vitest:** `8/8` passing (`src/utils/codeGenerator.test.ts`)
- **Production Build:** `tsc -b && vite build` green; `__glbInspectorDebug` confirmed absent from `dist/`
- **Playwright QA (all 5 checks):**
  - Multi-part `.glb` (`0.80 × 0.50 × 0.60m`, 6 meshes incl. `Panel-Front`, 3 materials + embedded texture): **PASS**
  - Orbit drag (>25px, 10px, right-pan) vs. click selection: **PASS**
  - Extreme scales (`0.10m` NDC `X [-0.683, 0.718]`; `12.00m` NDC `X [-0.687, 0.748]`): **PASS**
  - Real `KHR_draco_mesh_compression` `.glb` decoded locally (`0` external requests): **PASS**
  - 10-swap memory check (Swap 2 baseline `7 geometries / 3 textures` → Swap 10 `7 geometries / 3 textures`): **PASS**
