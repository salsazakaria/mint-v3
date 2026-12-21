# Mint.gg · `GLB → Brief` (Agent Context Generator)

A browser-only, zero-upload utility that inspects any `.glb` file locally and compiles a compact, token-lean **engineering brief** (`CONTEXT.md`, `cursor-rules.md`, `revision-prompt.txt`, or `model-manifest.json`) ready to paste into AI coding agents like Cursor, Claude Code, Codex, or Antigravity—complete with deterministic geometry diagnostics and a copy-paste **Mint MCP Revision Prompt**.

- **Live Preview:** https://mint-glb-brief.netlify.app
- **AI Agent Handoff Doc:** See [`AGENTS.md`](./AGENTS.md) for the complete architecture map, pure-core APIs, SSR/Tailwind notes, and production guardrails written specifically for coding agents.

---

## Features

- **100% Client-Side & Zero External Network Dependencies:** Local studio IBL lighting via `THREE.RoomEnvironment` + `PMREMGenerator`, bundled `Geist` + `Geist Mono` fonts, and a procedural `Demo_Cabinet.glb` on startup.
- **Visual Audit Viewport (Vanilla Three.js):** Interactive `OrbitControls`, full-pane drag-and-drop `.glb` loader, auto-framing camera with adaptive `near`/`far`, plus toggles for `Bounds Box`, `Pivot / Axes`, `Grid (1m)`, and `Human Ref (1.75m)`.
- **Deterministic Auto-Audit Diagnostics:** Flags `FLOOR_OFFSET`, `OFF_CENTER_PIVOT`, `SCALE_ANOMALY`, `UNNAMED_MESHES`, `SINGLE_MESH_RISK`, `HIGH_POLY_BUDGET`, `ANIMATION_CLIPS`, and `EMPTY_SCENE`.
- **4 Agent-Ready Output Formats:** `AGENTS.md`, `Cursor / Claude`, `Revision Prompt`, and `JSON Manifest` with `Ultra-Lean`, `Standard`, and `Full Audit` detail levels across `Three.js / R3F`, `Game Engine`, `Robotics / URDF`, and `AR / 3D Print` pipelines.
- **Resilient Edge-Case Guards:** Fast binary header detection for Draco/Meshopt compression, invalid-file toasts without wiping active state, Markdown prompt-hygiene sanitization, and verified zero-leak WebGL memory disposal.
- **Mint v3 Design System:** Official Mint pixel logo/wordmark, dark obsidian palette (`#090909` / `#0d0d0d` / `#212121`), and first-visit onboarding modal re-openable via the top-right `?` button.

---

## Handoff: Adding `GLB → Brief` to Production `mint.gg`

The codebase is cleanly split into a **pure headless engine** (zero React/DOM coupling) and a **self-contained React UI shell**, so your team can integrate it in three ways:

1. **Headless Engine inside existing `mint.gg` 3D viewer / asset pages (Fastest):**
   - Copy `src/types/brief.ts`, `src/utils/briefAnalyzer.ts`, and `src/utils/briefGenerator.ts`.
   - Call `analyzeScene(modelRoot, opts)` on any loaded `THREE.Object3D` and pass the returned `SceneReport` into `generateBrief(report, options)`.
   - Pipe `format: 'revision'` directly into Mint's model-refinement flow or MCP prompt box.
2. **Embedded Route in `mint.gg` (e.g. `/tools/glb-brief`):**
   - Port `src/components/*`, `src/utils/*`, `src/types/brief.ts`, and the component utility styles from `src/index.css` (scoping full-height layout to the route wrapper rather than `html, body`).
   - If `mint.gg` uses Next.js, wrap the mount in `'use client'` or `dynamic(..., { ssr: false })`.
   - Optional: pass an `initialGlbUrl` prop to fetch a user's Mint asset on mount, and wire self-hosted Draco/Meshopt decoders into `src/utils/glbLoader.ts` if needed.
3. **Standalone Subdomain / Subpath (`brief.mint.gg`):**
   - Deploy this repo directly via `netlify.toml` and bind `brief.mint.gg` (or reverse-proxy a subpath with Vite `base` configured).

### Copy-Paste Prompt for Your Team's AI Coding Agent

Paste this into Cursor, Claude Code, Codex, or Antigravity inside your `mint.gg` production repo:

```text
Integrate the Mint.gg "GLB -> Brief" tool from https://github.com/salsazakaria/mint-glb-brief into our production mint.gg app.

First read AGENTS.md in that repo to follow its exact module boundaries, Mint v3 tokens, and guardrails.

Target integration:
- [Choose one: Option A (headless brief/diagnostics drawer in our existing asset viewer) / Option B (full tool mounted at /tools/glb-brief)]
- Keep analyzeScene() and generateBrief() pure and excluded from scene helpers/grids.
- Preserve synchronous GPU disposal on model swap, Markdown sanitization, and responsive layout.
- If we already host Draco/Meshopt WASM decoders in prod, wire them into glbLoader.ts; otherwise keep the fast offline error toast.
- Port and run the Vitest suite (briefEngine.test.ts) and verify typecheck + production build pass cleanly.
```

---

## Project Structure

```text
├── AGENTS.md                        # AI-agent integration guide & guardrails
├── netlify.toml                     # Production SPA build & redirect config
├── public/                          # Official Mint favicon.svg & og.png
├── scripts/
│   ├── generate-fixtures.mjs        # Generates 8 synthetic GLB/text QA fixtures
│   └── qa-e2e.mjs                   # 12-check Playwright E2E + 10-swap memory leak suite
├── tests/fixtures/                  # Clean, flawed, heavy, tiny, huge, animated, Draco, invalid
└── src/
    ├── types/brief.ts               # Core SceneReport, Diagnostic & BriefOptions types
    ├── utils/
    │   ├── briefAnalyzer.ts         # Pure Three.js scene metrics & 8 diagnostic rules
    │   ├── briefGenerator.ts        # Pure 4-format brief compiler & Markdown sanitizer
    │   ├── glbLoader.ts             # Binary GLB header check, Draco guard, GLTFLoader wrapper
    │   ├── demoCabinet.ts           # Built-in procedural Demo_Cabinet.glb
    │   ├── threeHelpers.ts          # Recursive GPU disposal, 1.75m Human Ref, Pivot Axes
    │   └── __tests__/briefEngine.test.ts
    └── components/
        ├── TopHeader.tsx
        ├── Viewport3D.tsx
        ├── DiagnosticsStrip.tsx
        ├── BriefComposer.tsx
        ├── WelcomeModal.tsx
        └── ToastContainer.tsx
```

---

## Local Development & Verification

```bash
npm install
npm run dev          # Local dev server (exposes dev-only window.__glbBriefDebug)
npm run typecheck    # Strict TypeScript check
npm test             # 11 Vitest unit tests
npm run build        # Production build (strips __glbBriefDebug cleanly)
```

To run the full automated Playwright E2E + visual + 10-swap GPU leak suite (with `npm run dev` running on port `5173`):

```bash
node scripts/qa-e2e.mjs
```
