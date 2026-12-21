# Handoff: bringing mint-v3 into the production mint.gg app

This repo is the redesigned mint.gg marketing site plus four free GLB tools. It is a **working prototype with real content but no backend**: sign-in, checkout and model builds are placeholders. This guide is for the team (and your AI coding agents) moving it into the production mint.gg app.

- Live preview: https://mint-v3.vercel.app/ (also https://mint-v3.netlify.app)
- Read next: [`README.md`](./README.md) (page map, hooks, behaviour), [`DESIGN.md`](./DESIGN.md) + [`tokens.json`](./tokens.json) (design system), [`AGENTS.md`](./AGENTS.md) (repo rules for agents)

---

## 1. What's in the repo

| Part | Files | Tech | State |
| --- | --- | --- | --- |
| Landing | `index.html` | Static HTML, Tailwind v4 (precompiled), vanilla JS | Done; content synced with mint.gg 2026-12-21 |
| Create a 3D model | `chat.html`, `assets/js/chat.js` | same | UI done; build is a timer stand-in |
| Pricing (plans + packs) | `pricing.html`, `assets/js/pricing.js` | same | Done; checkout buttons link to mint.gg |
| Library | `free-models.html`, `explore.html`, `prompts.html`, `assets/js/library.js` | same | Done; detail pages link to mint.gg |
| Brand kit | `brandkit.html`, `assets/brand/` | same | Done (logo files, colours, type, boilerplate) |
| Dashboard (signed in) | `dashboard.html`, `assets/js/dashboard.js` | same | UI shell; no data |
| Canvas effects | `assets/js/*-field.js`, `dither.js`, `dot-icons.js` | vanilla canvas | Done |
| GLB tools | `apps/glb-to-code`, `apps/glb-diff`, `apps/glb-brief`, `apps/glb-card` | Vite + React 19 + three.js 0.176 + Tailwind v4 | Done, 100% client-side; served at `/tools/<name>/` |

Shared on every page: agent bar, header with the **Products** menu (Agent / Library / Free Tools), phone drawer, sign-in dialog, footer. Fonts: Geist + Geist Mono.

## 2. Pick an integration path

**A. Ship it as static pages (fastest).** Serve `dist/` (from `npm run build`) on mint.gg's domain, or copy the HTML pages + `assets/` into the app's static/public folder, and route `/`, `/pricing`, `/free-3d-models`, … to them. Then wire the backend hooks in section 4. Good for launching the marketing site quickly.

**B. Port into the app's framework (recommended long-term).** Rebuild each page as components in the production stack (e.g. Next.js / React). Treat the HTML as the visual spec: copy markup and Tailwind classes, reuse `tokens.json` for the theme, and port each `init*` function in `assets/js/main.js` to a component effect (they are self-contained and find elements by `data-*` hooks). Canvas effects port as-is inside a `useEffect` that calls the same code on a ref.

**Tools (either path).** They are standalone Vite apps. Either keep building them with `scripts/build-site.mjs` and serve `dist/tools/<name>/`, or move `apps/<name>/src` into the app and mount it at `/tools/<name>`. If you change the URL, update `base` in that tool's `vite.config.ts`. Each tool folder has its own `AGENTS.md` / `HANDOFF.md` / `INTEGRATION.md` from the agents that built it, with its headless engine APIs.

## 3. Build and run

```bash
npm run build                 # builds the 4 tools + copies the static site into dist/
SKIP_TOOLS=1 npm run build    # static site only
npx serve dist                # preview (serve over HTTP, not file://)
npm run build:css             # after changing Tailwind classes in the static pages
cd apps/<name> && npm install && npm run dev    # work on one tool
cd apps/<name> && npm test                      # that tool's unit tests
```

Node 20+. Netlify (`netlify.toml`) and Vercel (`vercel.json`) both run `npm run build` and publish `dist/`. The static pages need no build of their own; their CSS is committed in `assets/css/tailwind.build.css`. After any CSS/JS change, bump the `?v=` cache query (command in `AGENTS.md`).

**Tool QA:** the tools were copied from their own repos (salsazakaria/mint-glb-to-code, mint-glb-comparator, mint-glb-brief, mint-glb-card) with only small edits: `base` in `vite.config.ts`, the Mint logo → home link (`MintHome.tsx`), and in GLB → Code a base-aware Draco decoder path. Their tests came along and were run again after integration on 2026-12-22: all passed. `build-site.mjs` skips `tsc`, so re-run each tool's `npm test` (and e2e script) after changing a tool; e2e scripts that open the app at `/` need `/tools/<name>/`.

## 4. Backend work (search for `TODO`)

| What | Where | Wire to |
| --- | --- | --- |
| Sign in (Google + email) | `assets/js/main.js` → `initSignin`; dialog `#signin` on every page | Mint auth / OAuth. Today it opens `dashboard.html`. `/index.html#signin` opens the dialog. |
| Signed-in state | `assets/js/chat.js` → `SIGNED_IN` | Session + Credit balance |
| Build a model | `assets/js/chat.js` → `startBuild` | Mint build API; drive the build card from progress events. `chat.html?prompt=…&build=1` starts a build from any page. |
| Photo to 3D | `+` buttons (`data-signin`) in hero and composer | Upload + image-to-3D endpoint |
| Checkout | `pricing.html` → every `[data-checkout]` | Mint checkout per plan / pack (links to mint.gg/pricing and /packs for now) |
| Bulk ZIP Vault | `free-models.html` | Vault checkout |
| Dashboard | `dashboard.html`, `assets/js/dashboard.js` | Assets API, balance, account, sign-out |
| Agent setup | `assets/js/main.js` → `CLAUDE_URL`, `AGENT_PROMPT` | Real connector URL + per-agent setup prompts. MCP server: `https://mcp.mint.gg/mcp` |
| Placeholder links | `href="#"` (footer, agent bar) | Real destinations (README → "Before launch") |
| Share image URLs | `og:image` / `twitter:image` in every page | Point at mint.gg, e.g. `https://mint.gg/assets/img/og.png` |

## 5. Content kept in sync with mint.gg

Copied from mint.gg on 2026-12-21; keep these in step with the source of truth (ideally render them from the same data in production): plan and pack prices, Credit numbers (Low build up to 2,000, packs from $5), free model count (9,251), FAQ copy, library lists (categories, featured models, 200 prompt topics), sign-in copy. Library model/category/topic links point to mint.gg detail pages, which were not rebuilt.

## 6. Design rules (short)

Dark only, black & white; mint red `#f2412e` only for the logo mark and the live dot (one exception: the brand kit hero's pixel field). Headlines two-tone (white, then muted), regular weight, letter-spacing −0.04em; body −0.01em. Container `max-w-[1376px] px-6 md:px-12`. Buttons `.btn .btn-primary` / `.btn-secondary`. Full rules: `DESIGN.md`; browsable design system: https://claude.ai/artifact/VDNDG8tyKx9jebKKufy8co.

## 7. Known issues on mint.gg (production port) — fix these first

Checked on 2026-12-22 by comparing https://mint.gg/ with https://mint-v3.vercel.app/. Both bugs work in mint-v3 and fail on mint.gg for **one shared reason**: production scopes the site CSS under a wrapper (`<div class="mint-v3">`, so every rule became `.mint-v3 .something`), but `assets/js/main.js` puts some state **outside** that wrapper, on `<html>` or `<body>`. Those scoped rules can never match.

### 7.1 Phone menu doesn't open (reported on Android; it fails on every phone)

- **Symptom:** tapping the menu button does nothing visible.
- **Cause:** `initNav` (main.js) toggles `menu-open` on `<html>` (`document.documentElement`). Production CSS is `.mint-v3 .menu-open .menu-drawer { transform: none }`, which needs `.menu-open` *inside* `.mint-v3`. `<html>` is outside, so the drawer stays at `translateX(100%)` and the overlay stays at `opacity: 0`, even though `aria-expanded` flips to `true`.
- **How to confirm:** at a phone width, run `document.querySelector('[data-menu-btn]').click()` in the console. `<html>` gets `menu-open`, but `getComputedStyle(document.getElementById('mobile-menu')).transform` still reads `matrix(1, 0, 0, 1, 288, 0)`.
- **Fix (pick one):**
  1. CSS (smallest change): write the open-state rules from `<html>` down, outside the wrapper scope:
     ```css
     html.menu-open .mint-v3 .menu-overlay { opacity: 1; pointer-events: auto; }
     html.menu-open .mint-v3 .menu-drawer { transform: none; }
     html.menu-open .mint-v3 .menu-drawer .menu-item { opacity: 1; transform: none; }
     /* + the .menu-item:nth-child(n) transition-delay rules, same prefix */
     ```
  2. JS: toggle the class on the wrapper instead: in `initNav`, `const root = document.querySelector('.mint-v3') || document.documentElement;`. Do the same in `initSignin`, which reads `menu-open` from `document.documentElement`.
- **Same pattern, fix it too:** the dashboard drawer (`dashboard.js` toggles `dash-drawer-open` on `<html>`; CSS `html.dash-drawer-open …`) and the pricing view (`html[data-pricing-view='packs']` in styles.css, set in `pricing.html` / `pricing.js`). Keep these selectors starting at `html`, not under `.mint-v3`.

### 7.2 No feedback after clicking an agent in the top bar ("Add Mint to … Claude Code, ChatGPT, …")

- **Symptom:** clicking an agent copies its setup prompt (or opens Claude), but nothing tells the user. On mint-v3 a tooltip appears under the agent: "✓ Setup prompt copied — Paste it into Codex to connect Mint." On Claude: "Add Mint to Claude".
- **Cause:** `initAgentSetup` (main.js) creates the tooltip `<div class="setup-tip">` and appends it to `document.body`, outside `.mint-v3`. Production's `.mint-v3 .setup-tip { position: fixed; … }` never applies, so the tooltip renders as unstyled static text at the bottom of the page. The same tooltip serves the agent icons in the footer, so those are broken too.
- **How to confirm:** click an agent, then run `getComputedStyle(document.querySelector('.setup-tip')).position` in the console. It returns `static`; on mint-v3 it's `fixed`.
- **Fix (pick one):**
  1. JS: append the tooltip inside the wrapper: in `initAgentSetup`, `(document.querySelector('.mint-v3') || document.body).appendChild(tip);`
  2. CSS: un-scope the tooltip rules (`.setup-tip`, `.setup-tip.is-on`, `.setup-tip.is-above`, `.setup-tip-title`, `.setup-tip-body`, the arrow `::before`, and the phone rule that hides the arrow).
  3. In React, render the tooltip inside the page tree, e.g. a portal into the `.mint-v3` element.
- Also wire the real targets while you're there: `CLAUDE_URL` and `AGENT_PROMPT` in main.js (section 4).

### 7.3 Rule for the rest of the port

Anything main.js creates or flags **outside** the page wrapper must not depend on wrapper-scoped CSS. That covers classes or data attributes on `<html>`/`<body>`, and elements appended to `<body>`. Either put that state inside `.mint-v3`, or keep those selectors unscoped. Native `<dialog>` (sign-in) is fine as long as it stays inside the wrapper in the DOM. After the fix, test at 390px on a real Android and iPhone: menu open/close, sign-in from the menu, agent tooltip in the top bar and the footer.

---

## Prompt for your AI coding agent

Copy this into Claude Code, Cursor, Codex, Antigravity or similar, with both repos open:

```text
You are integrating the mint-v3 site (github.com/salsazakaria/mint-v3) into our production mint.gg app.

Read first, in this order: HANDOFF.md, README.md, DESIGN.md, tokens.json, AGENTS.md in mint-v3,
then the production app's own README and routing.

Goal: <pick one>
  A) serve mint-v3's built pages (npm run build → dist/) from the production app at the same URLs, or
  B) port <page name> into the production stack as components, matching the HTML/CSS 1:1.

Rules:
- Keep the design exactly: use tokens.json for colours/type/spacing, keep the black & white palette,
  mint red only for the logo mark and the live dot. Do not invent new styles; reuse existing classes.
- Keep JS behaviour: each init* in assets/js/main.js is self-contained and finds elements by data-* hooks.
  Port them as effects; keep prefers-reduced-motion handling and off-screen pausing in the canvas effects.
- The four GLB tools in apps/ are client-side Vite apps; mount them at /tools/<name>/ (or update base in
  vite.config.ts). Do not rewrite their engines. Run each tool's npm test and e2e script after moving it.
- First fix the two production bugs in HANDOFF.md section 7 (phone menu, agent tooltip): same root cause,
  wrapper-scoped CSS vs state on <html>/<body>.
- Wire the backend points listed in HANDOFF.md section 4 to our real auth, build API, checkout and
  assets API. Search for TODO in mint-v3 to find each one. Ask before changing pricing or copy.
- Content (prices, Credits, counts, FAQ) must come from our real source of truth, not hard-coded.
- Work page by page. After each page: run it, compare against https://mint-v3.vercel.app/ at
  1440px and 390px, and report what differs.
```
