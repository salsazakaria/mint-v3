# AGENTS.md — Production Handoff & Integration Guide (`mint.gg`)

> **Audience:** Human engineers and AI coding agents integrating **GLB Card** (Holo 3D Collectible Card Maker) into the production **`mint.gg`** application.  
> **Live Reference Build:** https://mint-glb-card.netlify.app  
> **Source Repo:** https://github.com/salsazakaria/mint-glb-card

---

## 1. Executive Summary

`mint-glb-card` is a self-contained, browser-only React + TypeScript + Vanilla Three.js studio that frames any binary `.glb` asset inside an interactive **5:7** trading card with holographic / lenticular optics and exports:
1. High-resolution **PNG** (`1000 × 1400`)
2. Seamless **WebM Loop** (`750 × 1050`, ~3.5s tilt + 360° spin)
3. Self-contained offline **Holo HTML** (single-file interactive card with embedded PNG + inline CSS/JS)

It already implements the **Mint v3** monochrome dark design system (`#090909` ink, `#0d0d0d` panel, `#212121` hairlines, white primary pills, Geist / Geist Mono typography, Sol Blaze `#f2412e` restricted strictly to the pixel `m` logo tile).

---

## 2. Module & File Architecture

Keep the pure utility layer (`src/utils/*`) decoupled from React UI chrome so `mint.gg` can either mount the whole studio or call individual pieces programmatically.

| Path | Responsibility | Safe to Reuse Standalone? |
|---|---|---|
| `src/types/card.ts` | All TypeScript interfaces (`RarityId`, `BackdropId`, `CardState`, `ModelStats`, `StageSettings`) | Yes |
| `src/utils/cardPresets.ts` | 6 rarity presets (`lenticular`, `mint`, `ultra`, `holo`, `rare`, `common`), 5 dark backdrops, tilt clamping (`clampTilt`, `mapPointerToTilt`), stat formatters, `escapeHtml`, `sanitizeFilename` | Yes (pure TS, zero DOM/Three deps) |
| `src/utils/modelFraming.ts` | `parseGlbFile`, `frameAndAnalyzeModel` (`Box3` auto-framing + near/far adaptation + triangle/mesh/size extraction), `computeNdcBounds`, `disposeObject3D` (recursive geometry/material/texture cleanup) | Yes (Three.js only) |
| `src/utils/demoModel.ts` | Procedural `Demo_Aegis_Core.glb` fallback asset | Yes (Three.js only) |
| `src/utils/cardComposer.ts` | Pure HTML5 2D `<canvas>` renderer: `drawCardFrame()`, `drawBackdropPattern()`, `drawLenticularOverlay()` | Yes (Canvas 2D only, no `html2canvas`) |
| `src/utils/exporters.ts` | `exportCardPng()`, `exportCardWebm()` (2-phase spin pre-capture + pure rAF `MediaRecorder` with `vp9`→`vp8`→`webm` fallback), `exportHoloHtml()` (strictly `escapeHtml`-sanitized offline HTML) | Yes |
| `src/components/CardStage.tsx` | Vanilla `three` (`WebGLRenderer`, `RoomEnvironment` + `PMREMGenerator`, `OrbitControls`) inside a 5:7 interactive card with pointer tilt, lenticular canvas overlay, drag-and-drop, and imperative `CardStageHandle` ref | Yes (drop-in React component) |
| `src/components/CardCustomizer.tsx` | Right customizer panel (`w-[320px] xl:w-[380px]`) for rarity, backdrop, sliders, metadata, stat chips, watermark toggle | Yes |
| `src/components/TopHeader.tsx` | `h-12` studio header (logo, filename pill, Upload/Demo, PNG/WebM/HTML exports, `?` help button) | Adapt or replace with `mint.gg` app navbar |
| `src/components/WelcomeModal.tsx` | First-visit Mint v3 onboarding dialog (re-openable via `?`) | Optional / wire to `localStorage` in prod |
| `src/App.tsx` | Full-viewport 2-pane studio shell + dev-only `window.__glbCardDebug` (tree-shaken in prod) | Reference shell |

---

## 3. Recommended Integration Paths into `mint.gg`

### Option A (Recommended): Mount as a Route in `mint.gg` (e.g., `/card` or `/studio/card`)

Use this when users click **"Make Collectible Card"** from a Mint.gg model detail page, generation result, or dashboard item.

**Steps for an AI Agent or Engineer:**
1. Copy `src/types/card.ts`, `src/utils/*`, and `src/components/*` into `mint.gg` (e.g., `src/features/glb-card/`).
2. Ensure dependencies are installed in `mint.gg`:
   - `three` (and `@types/three`)
   - `lucide-react`
   - Tailwind CSS v4 (or map the `@theme` tokens from `src/index.css` into `mint.gg`'s existing Tailwind config — they already match `mint-v3/assets/css/tailwind.css`).
   - Fonts: `mint.gg` already loads `Geist` and `Geist Mono`; you can drop `@fontsource-variable/*` imports if `mint.gg` serves Geist globally.
3. **Accept an initial Mint.gg model URL or `File` via route state / query / prop:**
   Add an optional prop to the studio shell:
   ```tsx
   interface GlbCardStudioProps {
     initialGlbUrl?: string;      // Signed/CORS-enabled GLB URL from Mint.gg storage
     initialFilename?: string;    // e.g. "Cyber_Helmet.glb"
     initialTitle?: string;
     initialSubtitle?: string;
     initialSerial?: string;
     showWelcomeByDefault?: boolean; // Set false when launched directly from a model page
   }
   ```
   Inside `useEffect`, fetch the `initialGlbUrl` as a `Blob` → `new File([blob], initialFilename, { type: 'model/gltf-binary' })` and pass it directly into `stageRef.current?.loadGlbFile(file)`. This automatically runs auto-framing, GPU cleanup, and populates `TRIS`, `PARTS`, and `SIZE` stats!
4. **Header integration:** Either keep `TopHeader.tsx` as a sub-toolbar under `mint.gg`'s global nav (change root container from `h-screen` to `h-[calc(100vh-var(--mint-nav-h))]`) or add a back-link on the Mint logo tile returning to `/dashboard` or `/explore`.
5. **Watermark & Serial Defaults:** Consider defaulting `serial` to the Mint.gg asset ID / edition number (e.g., `#042 / 100`) and keeping `showWatermark: true` for organic `Mint.gg` social attribution.

### Option B: Reuse the Compositor & Exporters Programmatically

If `mint.gg` wants a one-click **"Export Card PNG"** button inside its existing 3D model viewer without mounting the full studio UI:
- Call `drawCardFrame(ctx, 1000, 1400, { state, webglCanvas, tiltX: -6, tiltY: 8, includeFoil: true })` from `src/utils/cardComposer.ts`, passing your existing Three.js renderer's `domElement` (ensure `preserveDrawingBuffer: true` or call `renderer.render(scene, camera)` synchronously right before `drawCardFrame`).

### Option C: Quick Sub-App / Iframe Embed

Deploy this repo as a subdomain (e.g., `card.mint.gg`) or Netlify proxy path (`/card/*`), and optionally add a `postMessage` listener in `App.tsx` that accepts `{ type: 'LOAD_GLB', buffer: ArrayBuffer, filename: string }` from the parent `mint.gg` origin (validate `event.origin` strictly!).

---

## 4. Production Considerations & Known Constraints

1. **Draco & Meshopt Compressed `.glb` Files (IMPORTANT for `mint.gg`):**
   - Currently, `src/utils/modelFraming.ts` intentionally operates with **zero external CDN decoders** and fast-fails `.glb` files requiring `KHR_draco_mesh_compression` or `EXT_meshopt_compression` with a user-friendly toast.
   - **If `mint.gg` generates or hosts Draco/Meshopt-compressed `.glb` assets in production**, host the decoder WASM files locally under `public/decoders/draco/` (from `three/examples/jsm/libs/draco/gltf/`) and wire `DRACOLoader` + `MeshoptDecoder` inside `parseGlbFile()` in `src/utils/modelFraming.ts`, removing the fast-fail check in `inspectGlbHeader()`.
2. **CORS on Remote GLB URLs:**
   - When loading models from Mint.gg CDN/S3/R2 buckets via `fetch(initialGlbUrl)`, ensure the bucket returns `Access-Control-Allow-Origin` for `mint.gg` so `WebGLRenderer` and `canvas.toBlob()` / `toDataURL()` do not taint the canvas.
3. **WebGL Memory Lifecycle:**
   - `CardStage.tsx` disposes every previous model's geometries, materials, and texture maps on swap (`disposeObject3D`) and tears down `RoomEnvironment`, `PMREMGenerator`, `OrbitControls`, `ResizeObserver`, and `WebGLRenderer` on unmount. Verified flat (`12 === 12` geometries, `2 === 2` textures) across 10 consecutive swaps.
   - Avoid mounting multiple `<CardStage />` instances simultaneously on the same page (browsers cap active WebGL contexts at ~8–16).
4. **Dev-Only Debug Hook Stripping:**
   - `window.__glbCardDebug` in `src/App.tsx` is strictly guarded by `if (import.meta.env.DEV)`. Keep this guard intact so production bundles contain zero debug references.
5. **Security / XSS in Standalone Holo HTML Export:**
   - Every user-controlled text field (`title`, `subtitle`, `serial`, `badge`, `stats[*].label`, `stats[*].value`) is escaped via `escapeHtml()` in `src/utils/exporters.ts` before interpolation into the standalone `.html` template. If you add new user-editable metadata fields (e.g., creator handle or prompt text), always pass them through `escapeHtml()`.
6. **Onboarding Modal Persistence:**
   - `WelcomeModal` currently opens on each fresh visit (`useState(true)`). For `mint.gg` production, you may want to persist dismissal in `localStorage` (e.g., `mint_glb_card_seen_v1`) while keeping the `?` header button to reopen it anytime.
7. **Mint v3 Theme Guardrails:**
   - Keep app chrome dark-only monochrome (`#090909`, `#0d0d0d`, `#111111`, `#212121` borders, white primary pills).
   - Reserve Sol Blaze `#f2412e` (`--color-mint`) exclusively for the Mint pixel `m` logo tile (never buttons, text, borders, or sliders).
   - Respect `prefers-reduced-motion` (pauses `Auto-Sway` by default while still allowing manual tilt/toggle).

---

## 5. Verification Checklist After Integrating into `mint.gg`

Run these checks after wiring GLB Card into your production repo:

```bash
# 1. Unit tests (tilt math, stat formatting, XSS escaping, preset integrity)
npm test

# 2. TypeScript + production bundle build
npm run build

# 3. Confirm dev debug hook is stripped from production output
# (Should return 0 matches)
grep -r "__glbCardDebug" dist/ || true

# 4. Full Playwright E2E + Export + Memory Leak QA against dev server
# (Verifies PNG 1000x1400, offline Holo HTML + XSS, WebM EBML header, NDC framing, 10-swap memory)
QA_DEV_URL=http://localhost:5179/ node tests/runQa.mjs
```

### Key QA Contracts Already Verified
- **5:7 aspect ratio** preserved cleanly from `1440×900` down to `900×700`.
- **Extreme scale framing:** `0.05m` and `15m` `.glb` assets project all 8 bounding-box corners inside camera NDC `[-1, 1]`.
- **Exports:**
  - `*-card.png`: `1000 × 1400`, non-blank artwork variance verified.
  - `*-holo.html`: 0 external URLs, valid base64 PNG, XSS-safe, interactive offline via `file://`.
  - `*-card.webm`: valid EBML (`1A 45 DF A3`), 2-phase pre-capture + `vp9` → `vp8` → `webm` fallback.
- **GPU memory:** 0 leaked geometries or textures over 10 consecutive `.glb` swaps.
