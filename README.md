# Mint — site v3

**[→ Live preview: mint-v3.vercel.app](https://mint-v3.vercel.app/)**

[![Mint site v3](assets/img/og.png)](https://mint-v3.vercel.app/)

> **Moving this into the production mint.gg app?** Start with **[HANDOFF.md](./HANDOFF.md)**: integration paths, backend hooks to wire, and a copy-paste prompt for AI coding agents.

## Live pages

| Page | Link |
| --- | --- |
| Landing | [mint-v3.vercel.app](https://mint-v3.vercel.app/) |
| Dashboard | [/dashboard.html](https://mint-v3.vercel.app/dashboard.html) |
| Chat (create a 3D model) | [/chat.html](https://mint-v3.vercel.app/chat.html) |
| Pricing: plans | [/pricing.html](https://mint-v3.vercel.app/pricing.html) |
| Pricing: Credit Packs | [/pricing.html#packs](https://mint-v3.vercel.app/pricing.html#packs) |
| Free 3D models | [/free-models.html](https://mint-v3.vercel.app/free-models.html) |
| Explore featured 3D | [/explore.html](https://mint-v3.vercel.app/explore.html) |
| Prompt library | [/prompts.html](https://mint-v3.vercel.app/prompts.html) |
| Brand kit | [/brandkit.html](https://mint-v3.vercel.app/brandkit.html) |

**Free tools** (100% client-side)

| Tool | Link |
| --- | --- |
| GLB Card Maker | [/tools/glb-card/](https://mint-v3.vercel.app/tools/glb-card/) |
| GLB → Code (code inspector) | [/tools/glb-to-code/](https://mint-v3.vercel.app/tools/glb-to-code/) |
| GLB Brief (agent context generator) | [/tools/glb-brief/](https://mint-v3.vercel.app/tools/glb-brief/) |
| GLB Diff (topology comparator) | [/tools/glb-diff/](https://mint-v3.vercel.app/tools/glb-diff/) |

## Watch the film

[![Mint match-cut film: the logo stays centred while the scenes behind it change](assets/img/mint-match-cut.gif)](https://mint-v3.vercel.app/assets/video/mint-match-cut.mp4)

**[▶ Play with sound](https://mint-v3.vercel.app/assets/video/mint-match-cut.mp4)** (7.6 s, 1080p, 60 fps). Contains fast cuts and flashing images.

## About

The mint.gg landing page, rebuilt in a premium black-and-white style: near-black `#090909` canvas, Geist at regular weight, a white headline with a grey continuation line, white pill buttons and 1px hairlines. The visuals are black & white, mostly drawn live in `<canvas>` (dither, pixel and particle fields that react to the cursor). Mint red `#f2412e` is only used for the logo mark and the live dot.

Static HTML + Tailwind v4 + vanilla JS. No framework, no runtime dependencies, no build step needed to serve it.

- Live preview: https://mint-v3.vercel.app/ (also on https://mint-v3.netlify.app, both deploy from `main`)
- Repo: https://github.com/salsazakaria/mint-v3

## Tools (`apps/` → `/tools/`)

The four free GLB tools live in this repo and are served under `/tools/`:

| Path | Source | From repo |
| --- | --- | --- |
| `/tools/glb-to-code/` | `apps/glb-to-code` | salsazakaria/mint-glb-to-code |
| `/tools/glb-diff/` | `apps/glb-diff` | salsazakaria/mint-glb-comparator |
| `/tools/glb-brief/` | `apps/glb-brief` | salsazakaria/mint-glb-brief |
| `/tools/glb-card/` | `apps/glb-card` | salsazakaria/mint-glb-card |

They are Vite + React + three.js apps, 100% client-side. Each keeps its own `package.json`, README and tests; the changes made here are: `base: '/tools/<slug>/'` in `vite.config.ts`, the Mint logo at the top left of each tool's header linking to the home page (`src/components/MintHome.tsx` + the `mint-home*` rules at the end of `src/index.css`, identical in all four; the tools are client-side and need no sign-in, so there is no site navbar), and base-aware asset paths (the Draco decoder in glb-to-code).

**Build:** `npm run build` (scripts/build-site.mjs) installs and builds each tool, then copies the static site and the tools into `dist/`. Netlify (`netlify.toml`) and Vercel (`vercel.json`) both run it and publish `dist/`. `SKIP_TOOLS=1 npm run build` copies the static site only. Work on one tool with `cd apps/<slug> && npm install && npm run dev`.

The tool links in the Products menu point at `tools/<slug>/`.

## Run it

```bash
npm install
npm run dev           # serves the folder at http://localhost:3000
npm run watch:css     # rebuild Tailwind while you edit
npm run build:css     # one-off build: assets/css/tailwind.css -> assets/css/tailwind.build.css
```

`tailwind.build.css` is committed, so `index.html` works as soon as it's served. Serve over HTTP rather than opening the file directly: the dither intros read video pixels, which browsers block on `file://`, so the intros skip there.

**Cache-busting.** Netlify serves with "revalidate" caching, but every `<link>`/`<script>` in `index.html` also carries `?v=NNNNNN`. When you ship changed CSS or JS, bump it for all of them, for example:

```bash
V=$(date +%s | tail -c 7); sed -i -E "s#\?v=[a-z0-9]+\"#?v=$V\"#g" index.html
```

## Files

```
index.html                    the whole page; every section starts with a comment block
dashboard.html                signed-in "My assets" dashboard (sidebar, agent picker, empty states)
chat.html                     "Create a 3D model": prompt composer and build thread (rework of mint.gg/chat)
pricing.html                  plans + one-time Credit packs in one page (rework of mint.gg/pricing and /packs)
free-models.html              free CC0 3D models library (rework of mint.gg/free-3d-models)
explore.html                  featured models made with Mint Modeler (rework of mint.gg/explore)
prompts.html                  prompt library + free prompt generator (rework of mint.gg/prompts)
assets/js/library.js          search / tabs for the library pages, prompt generator, copy buttons
brandkit.html                 brand kit: logos, colour, type, rules, boilerplate (footer → Brandkit)
assets/brand/                 logo SVG + 1024px PNG files and Mint-brand-kit.zip
assets/css/tailwind.css       Tailwind entry + design tokens (@theme)
assets/css/tailwind.build.css compiled output (don't edit by hand)
assets/css/styles.css         custom CSS (buttons, reveals, drawer, agent bar, FAQ, dialog…), one commented block per feature
assets/js/main.js             page interactions; the header lists every init* function
assets/js/dashboard.js        dashboard: sidebar collapse/drawer, agent picker, asset tabs, menus
assets/js/chat.js             create page: composer, 1-click builds, build cards
assets/js/pricing.js          pricing: Plans/Credit packs toggle, annual/monthly switch
assets/js/dither.js           Bayer dither renderer (`wave` scene) + [data-dither-reveal] dissolve
assets/js/dot-icons.js        feature-card icons drawn in square pixels
assets/js/ring-field.js       ring of dashes that follows the cursor (agents section, sign-in popup)
assets/js/topo-field.js       bento 01: torus wireframe, cursor "retopologises" it into clean quads
assets/js/glow-field.js       hero: soft grey glow that follows the cursor (top-right space, desktop)
assets/js/m-field.js          closing CTA: pixels swarm into the Mint M as the cursor nears
assets/js/pixel-field.js      footer: cursor pixel grid (port of the mint.gg v2 hero)
assets/img/                   logo mark, favicon, placeholder avatar
assets/video/                 muted H.264 films + poster frames
assets/video/mint-match-cut.mp4  match-cut film with sound (README only, not used on the site); preview: assets/img/mint-match-cut.gif
netlify.toml                  publish ".", no build command
```

Every script finds its elements through `data-*` attributes and does nothing if they're missing, so sections can be moved or removed without touching JS. Every canvas effect pauses off-screen and honours `prefers-reduced-motion`.

## Page map

| # | Section | Markup hook | Script |
|---|---|---|---|
| 1 | "Add Mint to [your agent]" bar | `[data-agentbar]` | `initAgentBar`, `initAgentSetup` (main.js) |
| 2 | Header + phone drawer (Products dropdown: Mint 3D Agent, Library, Free Tools) | `[data-nav]`, `[data-products]`, `#mobile-menu` | `initNav`, `initProducts` |
| 3 | Hero: headline, prompt field with 1-click chips, three films, "Ship 3D" aside with the two CTAs, cursor glow | `[data-prompt]`, `[data-hero-videos]`, `[data-glow-zone]` | `initPrompt`, `initHeroVideos`, `heroIntro`, glow-field.js |
| 4 | "Connect to your [agent]" (scroll-driven, ring field) | `[data-agents-scroll]` | `initAgentSlot`, ring-field.js |
| 5 | Feature cards rail (Models, Packs, Worlds, Materials, Media) | `#features`, `[data-rail]` | `initRails`, dot-icons.js |
| 6 | "Production-ready by default" bento (01–05) | `#production` | topo-field.js, `initDitherClips`, `initTerminal`, dither.js |
| 7 | Benchmark film + live ranking | `#benchmark` | `initDitherClips`, `initBenchList` |
| 8 | Built for you (use cases) | `.corner-card` | CSS only |
| 9 | The open library (12 newest free models) | `#free` | `initCounters` |
| 10 | FAQ (scroll-driven on desktop) | `#faq` | `initFaqScroll` |
| 11 | Start free (credit stats) | `[data-count]` | `initCounters` |
| 12 | Closing CTA with the M field | `[data-m-field-host]` | m-field.js |
| 13 | Sign-in dialog | `#signin`, `[data-signin]` | `initSignin`, ring-field.js |
| 14 | Footer: agents, language menu, links, pixel field | `footer` | `initLangMenu`, `initAgentSetup`, pixel-field.js |

**Library pages** (free-models.html, explore.html, prompts.html; content synced from mint.gg 2026-12-21, open from the navbar Products menu). They share the pricing page's agent bar, header, drawer, sign-in dialog and footer. `[data-lib-search]` and `[data-lib-tab]` filter every `[data-lib-item]` on the page (`data-lib-text`, `data-lib-cat`); `[data-lib-status]` and `[data-lib-empty]` report the result. Model, category, collection and topic links go to their pages on mint.gg (not rebuilt here). The prompts.html builder (`[data-gen]`) joins Mint's 4-part formula, opens chat.html with it (`?prompt=`) or copies it. Explore's Remix opens chat.html with a starter prompt.

**pricing.html** (mint.gg/pricing + /packs). A toggle at the top switches Plans and Packs (`<main data-view>`, also `#plans` / `#packs` in the URL); Plans has an Annual / Monthly switch (`data-billing`). Elements marked `data-only="plans|packs|annual|monthly"` show in that state only. Shares the landing page's agent bar, header, drawer, sign-in dialog and footer (copied in; keep them in step when you change index.html). The nav and footer link to it as "Pricing"; the create page’s Packs / Annual buttons open it.

**chat.html** ("Create a 3D model", reworked from mint.gg/chat, content synced 2026-12-21). Empty state: headline, the paid-Credits notice, composer (Enter submits, Shift+Enter new line, 8,000 characters, Upload photo and Prompts tools). Prompts opens the prompt library inside the composer (`[data-prompts]`): Basic (Free) and Premium (600) tabs as on mint.gg; "Use prompt" or "Use Basic starter" (standard `.btn-secondary` buttons) fills the composer and closes it, Escape closes it. Pinned at the bottom of the library, example chips (Motorcycle … Lighthouse, `[data-prompt-example]`) each fill a full, detailed example prompt from mint.gg. There are also "Choose a starting point" chips that fill the composer. Generation needs paid Credits, so while signed out the submit button reads "Sign in to continue" and opens sign-in, keeping the prompt (`SIGNED_IN` in chat.js, TODO from auth). Signed in, a build switches `[data-chat]` to `data-state="thread"`: your message, then a build card (dither preview, timer, five steps) per build, with the composer docked below. Every "Create a 3D model" button links here; the hero prompt opens `chat.html?prompt=…&build=1`.

**dashboard.html** (signed-in, adapted from mint-v2's dashboard). Sidebar: collapse to an icon rail on desktop (Ctrl/⌘+B, remembered), drawer on phones. "Connect your agent" is a split button: the left half is a `[data-agent-setup]` item (main.js copies the prompt and shows the tooltip), the right half picks another agent. The asset tabs swap the empty state's crumb, copy and pixel icon (dot-icons.js). Hooks are `[data-dash-*]`; styles are the "Dashboard" block at the end of styles.css.

## Design tokens

The full design system lives in `DESIGN.md` (rules for AI agents), `tokens.json` (all tokens with usage notes) and the Mint Design System in Claude (https://claude.ai/artifact/VDNDG8tyKx9jebKKufy8co). The table below is the short version.

| Token | Value | Use |
|---|---|---|
| `ink` | `#090909` | page background |
| `panel` / `raised` | `#0d0d0d` / `#111111` | panels, hover fills |
| `line` / `line-strong` | `#212121` / `#2a2a2a` | hairlines, borders |
| `white` | `#ffffff` | headlines, primary text |
| `muted` | `#858585` | continuation lines, body |
| `dim` | `#5c5c5c` | numbers, meta, labels |
| `mint` | `#f2412e` | logo mark and live dot only |

- **Type:** Geist and Geist Mono from `@fontsource-variable` on jsDelivr (self-host if you prefer). Headings use `letter-spacing: -0.04em` (styles.css).
- **Layout:** container `max-w-[1376px] px-6 md:px-12` (1280px content); nav is 72px tall.
- **Media corners:** `rounded-[7.6px] border border-[#181818]` on every film and clip.
- **Headline pattern**, used on every section:

  ```html
  <h2 class="text-[30px] font-normal leading-[41.25px] text-white">
    White statement<br />
    <span class="text-muted">grey continuation line</span>
  </h2>
  ```
- **Buttons:** `.btn .btn-primary` (white pill) and `.btn .btn-secondary` (dark pill), inside `@layer components` so Tailwind utilities like `hidden` still win. `.link-arrow` is the circle-arrow text link.
- **Hover corners:** add `kind-card` or `corner-card` to a cell for the white corner brackets on hover.

## Behaviour notes

**Hero films.** `hero-01`, `hero-02` and `hero-03` play in turn with a crossfade. The first opens as live 1-bit dither that resolves into the video (`heroIntro`; timings at the top of the function) and stays grayscale via CSS. The film ends at 13s and has its black & white baked in. The arrow beside the film skips ahead and the bars show progress.

**Clips with a dither intro.** Any `[data-dither-clip]` (a `<video>` + `<canvas>`) plays when it scrolls into view, opens with a quick dither intro and pauses off-screen. Used by bento 02 (scale), bento 03 (parts) and the benchmark.

**Benchmark ranking.** Each row has `data-from` (the second the film reaches that entry). `initBenchList` highlights the row on screen. If `benchmark.mp4` is re-cut, update the rows and their times.

**Agent setup.** Everything with `data-agent-setup="Name"` (agent bar, its phone menu, footer symbols) copies `AGENT_PROMPT(name)` and shows a tooltip ("Setup prompt copied – paste it into Name"). Claude opens `CLAUDE_URL` instead. The "Connect to your [agent]" pill uses the same two constants.

**Ring field options.** `data-hover-reveal` means hidden on desktop until the cursor is over it. `data-anchor` means touch screens centre on that element. `data-spacing` and `data-radius` set the particle gap and the ring size.

**FAQ.** Copy is word for word from mint.gg. On desktop the section is pinned and scroll progress opens one question at a time; about a third of a screen per question, set by `.faq-scroll`. Phones keep tap-to-open.

**Footer agent symbols.** These are taken from the Figma "Partner Logos" frame with the wordmarks removed. They're stored once as an SVG sprite (`<symbol id="agent-…">`) and drawn with `<use>` in `currentColor`. Gemini's Figma mark is a blurred gradient, so the sprite has a flat four-point sparkle instead.

**Language menu.** Lists the 25 locales mint.gg offers. Each links to that locale's free-model library on mint.gg for now.

## Video

All films are muted H.264 (`-an`, `yuv420p`, `+faststart`) with a poster JPG.

```bash
# hero / general
ffmpeg -i in.mp4 -an -c:v libx264 -crf 24 -pix_fmt yuv420p -movflags +faststart assets/video/hero-0N.mp4
# bento 02 scale: 0:03.52–0:07, grayscale (starts after the "PS5" title card)
ffmpeg -ss 3.52 -to 7 -i console.mp4 -an -vf "scale=1280:-2,hue=s=0,fps=30" -c:v libx264 -crf 26 -pix_fmt yuv420p -movflags +faststart assets/video/scale.mp4
# bento 03 parts: HomePod 0:02–0:06 + drone 0:05–0:11, 0.4 s crossfade, grayscale
ffmpeg -ss 2 -to 6 -i homepod.mp4 -ss 5 -to 11 -i drone.mp4 -an -filter_complex "[0:v]scale=1280:-2,fps=30,format=yuv420p,setpts=PTS-STARTPTS[a];[1:v]scale=1280:-2,fps=30,format=yuv420p,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=0.4:offset=3.6,hue=s=0[v]" -map "[v]" -c:v libx264 -crf 26 -pix_fmt yuv420p -movflags +faststart assets/video/parts.mp4
# benchmark: full film, 1600px
ffmpeg -i benchmark.mp4 -an -vf "scale=1600:-2" -c:v libx264 -crf 25 -pix_fmt yuv420p -movflags +faststart assets/video/benchmark.mp4
```

## Before launch (TODO)

- **Share image.** `assets/img/og.png` (1200×630, red with the white mint mark) is the link preview on every page. The `og:image` / `twitter:image` tags point at mint-v3.netlify.app; switch them to `https://mint.gg/assets/img/og.png` when the site moves to mint.gg.
- **Checkout.** Every `[data-checkout]` button on pricing.html links to mint.gg/pricing or /packs for now. Start Mint's checkout for that plan or pack instead. Prices, Credits and copy were synced with mint.gg/pricing and /packs on 21 Dec 2026 (annual plans save 25%).
- **Builds.** `chat.js` → `startBuild()` only plays the five steps on a timer (about five minutes) as a stand-in and never finishes. Wire it to Mint's build API and progress events, show the finished model in the card, and wire Upload photo (it opens sign-in for now).
- **Auth.** Wire the sign-in dialog: point "Continue with Google" at Mint's OAuth start, and post the email form to Mint's sign-in endpoint (`initSignin` in main.js). Until then both go straight to `dashboard.html`.
- **Dashboard data.** `dashboard.html` shows a placeholder user (name, email, avatar), a fixed 5,000 Credits balance and zero assets. Load the account, balance and assets from Mint's API, render a grid when there are assets, and wire Refresh, Account, Sign out and Create a 3D model.
- **Agent setup.** Set `CLAUDE_URL` (the Claude connector link) and the real per-agent `AGENT_PROMPT` in main.js.
- **Placeholder links (`href="#"`).** the agent links in the top bar, Tools, Explore, Brandkit, X, and the Mint logo links.
- **Library.** The 12 thumbnails load from `https://mint.gg/free-3d-models/...` and match mint.gg's "New free 3D models" at handoff. Refresh them, or render the grid from Mint's API. Same-origin images would also allow real canvas dithering instead of the CSS `.photo-dither` treatment.
- **Numbers to keep in sync with mint.gg.** Free models (9,251), the $5 Intro Credit Pack, Low build (2,000), benchmark scores, FAQ copy, and every price, Credit amount and plan feature on pricing.html.
- **Illustrative UI.** The GLB file card and the agent terminal in the bento are mock-ups; check the file name, size, part count and `mint.create_model` against the real product.
- **Languages.** Point the footer language menu at localized versions of this page once they exist.
- **Copyright year.** Fixed at 2027 in the footer.
