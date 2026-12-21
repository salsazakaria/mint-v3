# AGENTS.md — Mint.gg Production Integration Guide (`GLB → Brief`)

> **Audience:** AI coding agents (Cursor, Claude Code, Codex, Antigravity) and Mint.gg engineers integrating `GLB → Brief` into the production `mint.gg` application.

## 1. What This Repo Contains

A zero-backend, client-side `.glb` spatial inspector and LLM engineering brief generator styled to the **Mint v3 obsidian design system** (`#090909` ink, `#0d0d0d` panel, `#212121` hairlines, `#f2412e` Mint pixel mark, `Geist` + `Geist Mono`).

- **Live Reference Preview:** https://mint-glb-brief.netlify.app
- **Stack:** Vite 6 + React 19 + TypeScript 5.8 + Tailwind CSS v4 + vanilla `three` (`0.176.x`) + `lucide-react`
- **Zero External Runtime Dependencies:** Lighting is local (`RoomEnvironment` + `PMREMGenerator`), fonts are bundled (`@fontsource-variable/geist`, `@fontsource-variable/geist-mono`), and the default startup model (`Demo_Cabinet.glb`) is procedural.

---

## 2. Clean Architecture Boundary (Pure Core vs. UI Shell)

The analysis and brief-generation logic is **strictly decoupled from React and the DOM** so you can either embed the full UI or import only the headless TypeScript engine into `mint.gg`'s existing 3D viewer / asset detail page.

| File | Layer | Responsibility | External Deps |
| --- | --- | --- | --- |
| `src/types/brief.ts` | Pure Types | `SceneReport`, `DiagnosticItem`, `BriefOptions`, `GeneratedBrief`, `MeshNodeInfo`, `MaterialInfo` | None |
| `src/utils/briefAnalyzer.ts` | Pure Engine | `analyzeScene(root, opts)` & `withPolyBudget(report, budget)` — deterministic spatial metrics & 8 diagnostic rules | `three` only |
| `src/utils/briefGenerator.ts` | Pure Engine | `generateBrief(report, opts)` & `sanitizeMarkdown(str)` — 4 formats (`AGENTS.md`, `Cursor / Claude`, `Revision Prompt`, `JSON Manifest`), 3 detail levels, 4 pipelines | None (pure TS) |
| `src/utils/glbLoader.ts` | Browser Util | `parseGlbFile(file)` — binary GLB magic/JSON pre-check, fast Draco/Meshopt detection, 5s timeout guard, `GLTFLoader.parseAsync` | `three` + Web `File` |
| `src/utils/threeHelpers.ts` | Three.js Util | `disposeObject3D`, `disposeMaterial`, `createHumanRefGroup` (1.75m scale ref), `createPivotAxesGroup`, `formatBytes` | `three` + `Canvas` (sprite label) |
| `src/utils/demoCabinet.ts` | Procedural Demo | `buildDemoCabinet()` — procedural `Demo_Cabinet.glb` with intentional quirks (`+0.12m` floor offset, `+0.08m` X pivot offset, 1 unnamed mesh) | `three` |
| `src/components/Viewport3D.tsx` | UI (Client) | Vanilla Three.js canvas (`RoomEnvironment`, `OrbitControls`, `ResizeObserver`, drag-and-drop, visual aids, GPU disposal on swap) | React, `three`, `lucide-react` |
| `src/components/BriefComposer.tsx` | UI (Client) | Format tabs, Detail/Pipeline/Budget selectors, Material/Snippet toggles, preview pane, Copy (`Copied!`), Download | React, `lucide-react` |
| `src/components/DiagnosticsStrip.tsx` | UI (Client) | Scrollable diagnostic cards with severity badges (`OK`/`INFO`/`WARN`/`ERR`) and numeric readings | React, `lucide-react` |
| `src/components/TopHeader.tsx` | UI (Client) | Mint pixel logo/wordmark, file upload & demo buttons, diagnostic status pill, token readout, `?` help button | React, `lucide-react` |
| `src/components/WelcomeModal.tsx` | UI (Client) | First-visit Mint onboarding modal (`localStorage` key `mint-glb-brief:welcome-dismissed`), re-openable via `?` | React, `lucide-react` |
| `src/components/ToastContainer.tsx` | UI (Client) | Dismissible error/warning toast stack | React, `lucide-react` |
| `src/App.tsx` | App Shell | Full-viewport (`h-screen w-screen`) composition wiring all state | React |

---

## 3. Production Integration Playbook (`mint.gg`)

Choose the integration tier that matches where `GLB → Brief` lives in `mint.gg`:

### Option A — Headless Engine Inside Existing `mint.gg` Viewer / Asset Page (Recommended for Asset Detail Pages)
If `mint.gg` already has a 3D model viewer (e.g., on generated asset pages or the Mint workbench) and you want an **"Export Agent Brief" / "Auto-Audit"** tab or drawer:

1. Copy only these 3 files (plus `src/utils/threeHelpers.ts` if you want `formatBytes`):
   - `src/types/brief.ts`
   - `src/utils/briefAnalyzer.ts`
   - `src/utils/briefGenerator.ts`
2. Pass your already-loaded `THREE.Object3D` (model root ONLY — **never** include grid, lights, skybox, or helpers!) into `analyzeScene`:
   ```ts
   import { analyzeScene, withPolyBudget } from './utils/briefAnalyzer';
   import { generateBrief } from './utils/briefGenerator';

   const report = analyzeScene(modelRoot, {
     fileName: asset.name,
     fileSizeBytes: asset.sizeBytes,
     animations: gltf.animations,
     polyBudget: 15000, // 15000 | 50000 | 100000
   });

   const brief = generateBrief(report, {
     format: 'agents',          // 'agents' | 'cursor' | 'revision' | 'json'
     detailLevel: 'standard',   // 'ultra-lean' | 'standard' | 'full-audit'
     pipeline: 'three-r3f',     // 'three-r3f' | 'game-engine' | 'robotics-urdf' | 'ar-3d-print'
     polyBudget: 15000,
     includeMaterialValues: true,
     includeCodeSnippet: true,
   });
   ```
3. **Mint MCP Wiring:** When `report.diagnostics` has warnings, `format: 'revision'` outputs a ready-to-submit plain-English revision prompt you can pipe directly into Mint's refinement prompt input or MCP tool.

### Option B — Embed Full Tool as a Route in `mint.gg` (e.g., `/tools/glb-brief` or `/brief`)
If mounting the complete 2-pane utility inside an existing React / Next.js / Vite app:

1. **Copy source files:** `src/types/brief.ts`, `src/utils/*`, `src/components/*`, and merge the CSS custom properties + utility classes (`.btn-primary`, `.btn-secondary`, `.glass`, `.seg`, `.corner-card`, `.mint-select`, `.modal-backdrop`, `.modal-card`) from `src/index.css`.
   - **Important:** Do **not** copy the global `html, body, #root { overflow: hidden; }` rule from `src/index.css` into a multi-page app—scope the full-height container (`h-[calc(100vh-var(--nav-height))] overflow-hidden`) to the tool wrapper component instead.
2. **Next.js / SSR Guard:** Add `'use client';` at the top of `App.tsx` (or lazy-load via `next/dynamic(() => import('./GlbBriefApp'), { ssr: false })`) because `Viewport3D.tsx`, `WelcomeModal.tsx`, and `threeHelpers.ts` access `window`, `document`, `ResizeObserver`, and WebGL.
3. **Pre-loading a Mint.gg Asset URL:** To open the tool pre-loaded with a generated Mint asset instead of `Demo_Cabinet.glb`, accept an optional `initialGlbUrl?: string` prop on `App`, fetch it as an `ArrayBuffer`, construct a `new File([buffer], fileName, { type: 'model/gltf-binary' })`, and pass it to `handleUploadFile(file)`.
4. **Draco / Meshopt Support (Optional Upgrade for Prod):** This standalone tool intentionally ships zero external CDN decoders and fails fast on Draco/Meshopt files. If `mint.gg` prod self-hosts Draco/Meshopt WASM decoders (e.g., `/decoders/draco/`), attach `DRACOLoader` / `MeshoptDecoder` in `src/utils/glbLoader.ts` and remove the `COMPRESSED_UNSUPPORTED` pre-check in `inspectGlbHeader()`.
5. **Tailwind v3 Compatibility Note:** This repo uses Tailwind CSS v4 (`@import "tailwindcss";` + `@theme`). If `mint.gg` prod uses Tailwind v3, map the `--color-*` tokens from `src/index.css` into `tailwind.config.js` `theme.extend.colors`.

### Option C — Standalone Subdomain / Reverse Proxy (`brief.mint.gg` or `mint.gg/glb-brief`)
Deploy this repository directly on Netlify (using existing `netlify.toml`) and either:
- Attach custom domain `brief.mint.gg`, or
- Proxy `mint.gg/glb-brief/*` to this deployment (set `base: '/glb-brief/'` in `vite.config.ts` if served under a subpath).

---

## 4. Non-Negotiable Engineering Guardrails

Do not regress these verified behaviors when integrating:

1. **Helper Exclusion from `SceneReport`:** Visual aids (`Bounds Box`, `Pivot / Axes`, `Grid`, `1.75m Human Ref`) live in the outer Three.js scene and **must never** be children of the analyzed `modelObject`.
2. **GPU Memory Disposal:** `Viewport3D.tsx` synchronously calls `disposeObject3D(previousModel)` on every swap and on unmount (verified flat across 10 consecutive swaps with 0 geometry/texture leaks). Keep disposal ownership in one place—never double-dispose or leave orphan geometries.
3. **Markdown Prompt-Hygiene Sanitization:** Untrusted `.glb` mesh/material/clip names can contain backticks, pipes, or newlines. Always route them through `sanitizeMarkdown()` before interpolating into Markdown output.
4. **Dev-Only Debug Hook Strip:** `window.__glbBriefDebug` in `src/components/Viewport3D.tsx` is strictly gated behind `if (import.meta.env.DEV)`. Keep it gated (or remove it in prod integration) so production bundles contain zero references to `__glbBriefDebug`.
5. **Mint Design System Tokens:** Keep Mint red (`#f2412e`) strictly on the logo tile and `.dot-live` indicator; keep Geist tracking at `-0.01em` (body/controls) and `-0.04em` (headings), with `prefers-reduced-motion` respected.

---

## 5. Verification Commands

Run after any integration change:

```bash
npm run typecheck          # TypeScript strict check (tsc --noEmit)
npm test                   # 11 Vitest unit tests (briefAnalyzer + briefGenerator)
npm run build              # Production build (tsc -b && vite build)
```

Full browser E2E, visual, error-handling, responsive, and 10-swap GPU memory leak QA (requires Vite dev server running on `http://127.0.0.1:5173/`):

```bash
node scripts/generate-fixtures.mjs   # Regenerates 8 binary/text fixtures in tests/fixtures/
node scripts/qa-e2e.mjs              # Runs 12 Playwright E2E + memory-leak assertions
```
