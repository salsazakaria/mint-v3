# Notes for coding agents

If you are integrating this site into the production mint.gg app, read `HANDOFF.md` first. Otherwise read `README.md` first: it has the page map (section → markup hook → script), the design tokens and the launch TODOs.

**Design:** before any UI work, read `DESIGN.md` (the rules, written for agents) and `tokens.json` (every colour, type style, spacing step, radius, shadow and layout size, each with a usage note). The browsable Mint Design System, with live component previews, is https://claude.ai/artifact/VDNDG8tyKx9jebKKufy8co. Use only those tokens and the existing component classes; if you need something new, say so instead of inventing it. Keep `tokens.json` in step with `assets/css/tailwind.css` and `styles.css` when you change a value.

## Stack and workflow

- Static site: `index.html` (landing), `chat.html` (create a 3D model), `pricing.html`, the library pages `free-models.html`, `explore.html` and `prompts.html`, the brand kit `brandkit.html`, and `dashboard.html` (signed-in) + Tailwind v4 + vanilla JS. No framework, no bundler, no runtime dependencies.
- Tailwind classes are compiled from `assets/css/tailwind.css` into the committed `assets/css/tailwind.build.css`. After adding or changing classes in `index.html` or `assets/js/`, run `npm run build:css` and commit the output.
- After changing any CSS or JS, bump the `?v=` query on every `<link>`/`<script>` in every page:
  `V=$(date +%s | tail -c 7); sed -i -E "s#\?v=[a-z0-9]+\"#?v=$V\"#g" index.html chat.html pricing.html dashboard.html free-models.html explore.html prompts.html brandkit.html`
- Deploys (Netlify and Vercel) run `npm run build` (scripts/build-site.mjs) and publish `dist/`: the static pages are copied as-is, and the GLB tools in `apps/` (Vite + React + three.js) are built into `dist/tools/<slug>/`. See README → Tools. Keep `apps/*/src/components/MintHome.tsx` identical across the tools.
- Test over HTTP (`npm run dev`), not `file://`: the video dither intros read pixels from the video and skip on `file://`.

## Conventions

- **Hooks:** JS finds elements by `data-*` attributes, never by Tailwind classes. Each `init*` in `main.js` and each standalone script exits quietly if its hook is missing. Keep it that way.
- **One file per canvas effect:** `ring-field`, `topo-field`, `glow-field`, `m-field`, `pixel-field`, `dot-icons`, `dither`. Each has a header comment listing its attributes. Every effect pauses off-screen (IntersectionObserver), resizes with ResizeObserver, and respects `prefers-reduced-motion` (a still frame or nothing).
- **Palette is black & white.** Particles and pixels use white `#ffffff`/`#f0f0f0`, light grey `#d9d9d9` and grey `#646464`. Mint red `#f2412e` is reserved for the logo mark and the live dot in the agent bar. Don't reintroduce red into the effects (one exception: the brand kit hero's pixel field uses red cells on purpose).
- **Type:** headlines are two-tone (white line, then `text-muted`), `font-normal`, `letter-spacing: -0.04em` (set globally for h1–h3).
- **Containers:** `mx-auto max-w-[1376px] px-6 md:px-12`. Media gets `rounded-[7.6px] border border-[#181818]`.
- **Buttons:** `.btn.btn-primary` / `.btn.btn-secondary` live in `@layer components` so utilities (e.g. `hidden md:inline-flex`) override them.
- **Copy** in the FAQ, sign-in dialog, credit numbers and library is taken from mint.gg. Change it there first, or keep the two in sync.
- **Videos:** muted, `playsinline`, H.264 `yuv420p` + `faststart`, with a poster JPG. Black & white clips have the grayscale baked in with ffmpeg (commands in README).

## Placeholders still to wire (search for `TODO`)

`CLAUDE_URL` and `AGENT_PROMPT` (main.js), `startBuild` (chat.js), the `[data-checkout]` buttons (pricing.html), the auth calls in `initSignin` (main.js), and the `href="#"` links listed in README → "Before launch".
