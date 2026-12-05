# Mint — site v3

A rebuild of the mint.gg landing page in a Polar-inspired system: near-black `#090909` canvas, Geist at regular weight, white headline + gray continuation line, white pill buttons, 1px `#1f1f1f` hairlines, numbered feature sections. Polar's monochrome photography and line art are replaced by one visual language: **1-bit ordered dither**, drawn live in `<canvas>`.

Static HTML + Tailwind v4 + vanilla JS. No framework, no runtime dependencies.

## Run it

```bash
npm install
npm run build:css     # compiles assets/css/tailwind.css -> assets/css/tailwind.build.css
npm run dev           # serves the folder at http://localhost:3000
```

Use `npm run watch:css` while editing markup. When you ship changed CSS or JS, bump the `?v=` on its `<link>`/`<script>` tag in `index.html` so returning visitors get the new file. A compiled `tailwind.build.css` is already checked in, so `index.html` works straight away.

## Structure

```
index.html                    the page, section by section (each section is commented)
assets/css/tailwind.css       Tailwind entry + design tokens (@theme)
assets/css/tailwind.build.css compiled output (do not edit)
assets/css/styles.css         custom CSS: buttons, reveals, glass cards, photo dither, marquee
assets/js/dither.js           dither engine + all scenes
assets/js/dot-icons.js        feature-card icons: square-pixel diagrams (straight lines = gapped pixels, 45° = corner-touching stairs, light/grey alternating), slow subtle motion
assets/js/ring-field.js       'Connect to your [agent]' background: a ring of small rectangles that follows the cursor (inspired by antigravity.google)
assets/js/topo-field.js       bento 01: torus wireframe that snaps from raw scan to clean quad loops under the cursor
assets/js/glow-field.js       hero: soft light-grey glow follows the cursor in the open space top-right (desktop)
assets/js/pixel-field.js      footer: cursor-reactive pixel grid ported from the mint.gg v2 hero (small cells, B&W, low strength)
assets/js/m-field.js          closing CTA: tiny pixels that swarm into the Mint M as the cursor nears
assets/js/main.js             reveals, mobile menu, card rail, terminal playback, counters
assets/img/                   logo mark + favicon
assets/video/                 hero films (muted H.264, faststart) + poster frames
```

## Design tokens

| Token | Value | Use |
|---|---|---|
| `ink` | `#090909` | page background (Polar's) |
| `panel` / `raised` | `#0d0d0d` / `#111111` | visual panels, hover fills |
| `line` / `line-strong` | `#212121` / `#2a2a2a` | hairlines, borders |
| `white` | `#ffffff` | headlines, primary text |
| `muted` | `#858585` | continuation lines, body |
| `dim` | `#5c5c5c` | numbers, meta, labels |
| `mint` | `#f2412e` | accent, used sparingly (status dots, brightest dither pixels) |

Type: Geist (sans) and Geist Mono, both loaded from `@fontsource-variable` on jsDelivr. Self-host for production if you prefer.

Headline pattern, used on every section:

```html
<h2 class="text-3xl md:text-4xl font-normal text-white">
  White statement<br />
  <span class="text-muted">gray continuation line</span>
</h2>
```

Buttons: `.btn .btn-primary` (white pill), `.btn .btn-secondary` (dark pill), `.btn-sm` for compact. `.link-arrow` is the circle-arrow text link.

## Hero films

The hero plays `assets/video/hero-01.mp4`, `hero-02.mp4` then `hero-03.mp4` (13s cut, black & white baked in) on a loop with a crossfade (`initHeroVideos` in `main.js`). The frame is `aspect-video` (16:9) to match the 1920×1080 sources, so nothing is cropped. Audio was stripped. Films pause when the hero is off-screen, the small bars bottom-right show progress and jump between films, and `prefers-reduced-motion` shows the first poster frame instead. **Intro:** on first load the opening film is drawn live as 1-bit Bayer dither (pixels resolve from 14px to 3px), dissolves into the real video by ~2.4s (`heroIntro` in `main.js`; timings are at the top of that function). The first film plays fully in black & white via `style="filter: grayscale(1)"` on its `<video>` tag; the second film is in colour.

To add or swap films, encode with:

```bash
ffmpeg -i in.mp4 -an -c:v libx264 -crf 24 -pix_fmt yuv420p -movflags +faststart assets/video/hero-0N.mp4
```

## The dither engine (`assets/js/dither.js`)

Every visual is a scene: a function that writes brightness (0–1) per cell into a low-res buffer. The engine thresholds that against an 8×8 Bayer matrix and paints lit cells. The canvas is upscaled with `image-rendering: pixelated`, so pixels stay crisp at any size.

```html
<canvas data-dither="camera" data-cell="3" data-accent="#f2412e"></canvas>
```

| Attribute | Default | |
|---|---|---|
| `data-dither` | required | scene name |
| `data-cell` | `3` | CSS px per pixel (bigger = chunkier, faster). Phones use one step finer |
| `data-color` | `#ffffff` | pixel colour |
| `data-accent` | none | colour for the brightest pixels |
| `data-fps` | `30` | frame cap |
| `data-speed` | `1` | time multiplier |
| `data-static` | off | render one frame only |

Scenes: `camera` (hero), `exploded`, `topology`, `torus`, `pack`, `material`, `terrain`, `media`, `scale`, `orbit`, `wave`, `waveDim`, `grain`. The 3D scenes use a small allocation-free SDF raymarcher, so to add a scene, write an `sdf(x, y, z)` with the primitives in the file (`sdRoundBox`, `sdSphere`, `sdTorus`, `sdCylX/Y/Z`) and wrap it in `raymarchScene`.

Performance: one shared `requestAnimationFrame` loop, canvases pause off-screen (IntersectionObserver), and `prefers-reduced-motion` renders a single still frame.

**Dither dissolve reveal.** Add `data-dither-reveal="8"` (cell size) to any block and it dissolves in through a Bayer pattern when scrolled into view. `data-reveal-delay` and `data-reveal-duration` (ms) tune it.

**Text/blocks reveal.** `data-reveal` fades, unblurs and lifts an element, with an optional `data-reveal-delay`.

## Closing CTA M field (`assets/js/m-field.js`)

The panel carries `data-m-field-host`; inside it, `data-m-field` is the canvas layer and
`data-m-field-quiet` wraps the copy (pixels behind it are dimmed). The M is the 5 × 4 block
grid from the logo (`BLOCKS` at the top of the file). Each block edge that faces empty space
becomes a line of lattice pixels, with a sparse fill inside.

- Desktop: pixels nearest the cursor form first; the whole mark resolves near the centre and
  dissolves when the cursor leaves the panel.
- Touch: the mark forms on its own while the panel is in view.
- Reduced motion: drawn once, fully formed.
- Overall strength: `OPACITY`. Colours (B&W): `MINT` (formed grey), `WHITE` (formed white; a random half of the pixels each), `GREY`, `AMBIENT` at the top of the file.

## Production bento (`#production`)

The five features (01 topology, 02 scale, 03 parts, 04 GLB, 05 agents) live in one 12-column
bento: topology spans two rows on the left, scale and parts stack on the right, GLB and the
agent terminal share the bottom row. Each cell keeps its old id, so `#topology` … `#agents`
links still land on it. On phones the cells stack in order.

01 Clean topology is `assets/js/topo-field.js`: a turning torus wireframe (`U` × `V` quads) that
starts as a raw scan (jittered vertices, stray triangle diagonals). The cursor works like a
retopology brush: vertices near it snap onto clean quad edge loops, the two loops under it light
up, and cleaned areas hold for `HOLD` seconds (2.5) before slowly relaxing back. The readout shows the share of the mesh that is clean.
Touch screens get a drifting brush; reduced motion shows a still, clean mesh.

02 True to scale plays `assets/video/scale.mp4` (3.5 s loop cut from 0:03.52–0:07 of the source, skipping the "PS5" title card;
black & white baked in, no audio). Any `[data-dither-clip]` wrapper (a `<video>` + `<canvas>`)
starts when it scrolls into view (02 scale and 03 parts both use one) and opens with a quick dither intro (`initDitherClips` in
main.js, reusing the hero intro). Re-cut:
03 Separate parts plays `assets/video/parts.mp4`: the HomePod (0:02–0:06 of its source) then the drone
(0:05–0:11 of its source), joined with a 0.4 s crossfade, 9.6 s loop, black & white:
`ffmpeg -ss 2 -to 6 -i homepod.mp4 -ss 5 -to 11 -i drone.mp4 -an -filter_complex "[0:v]scale=1280:-2,fps=30,format=yuv420p,setpts=PTS-STARTPTS[a];[1:v]scale=1280:-2,fps=30,format=yuv420p,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=0.4:offset=3.6,hue=s=0[v]" -map "[v]" -c:v libx264 -crf 26 -pix_fmt yuv420p -movflags +faststart assets/video/parts.mp4`
`ffmpeg -ss 3.52 -to 7 -i source.mp4 -an -vf "scale=1280:-2,hue=s=0,fps=30" -c:v libx264 -crf 26 -pix_fmt yuv420p -movflags +faststart assets/video/scale.mp4`

## Benchmark (`#benchmark`)

Replaces the old showcase marquee. The film `assets/video/benchmark.mp4` (Mini Cooper ranking,
1600px, no audio, dither intro) takes 8 of 12 columns; the full ranking (01–09, copied from the
film) sits on the right, pinned to the film's height on desktop and stacked below it on phones.
Each row has `data-from` = the second the film reaches that entry; `initBenchList` (main.js)
highlights the row on screen. If the film is re-cut, update the rows and their `data-from` times.
"See the full benchmark" goes to https://mint.gg/benchmark; the nav's Benchmark link scrolls here.

## FAQ (`#faq`)

After the library. Six questions copied word for word from mint.gg; native `<details>` (no JS),
first one open. Keep it in sync with mint.gg when their FAQ changes.
Desktop (≥1024px): the section is pinned while you scroll through it and scroll progress opens
one question at a time (`initFaqScroll` in main.js; height set by `.faq-scroll` in styles.css,
about a third of a screen per question). Clicking a question scrolls to it. Phones keep tap-to-open.

## Footer

Polar / Spline-style layout: brand + "Works with your agent" + language menu on the left, link
columns on the right, a "Get started" link and the copyright row underneath.
- Agent symbols (OpenAI, Cursor, Codex, OpenClaw, Claude, Gemini, Devin, Grok Bot, Nebula, Grok)
  come from the Figma "Partner Logos" frame with the wordmarks removed. They live once in an SVG
  sprite at the top of the footer (`<symbol id="agent-…">`) and are drawn with `<use>`, in
  `currentColor` (grey, white on hover). Gemini's mark in Figma is a blurred gradient; the sprite
  uses a flat four-point sparkle instead.
- Language menu (`initLangMenu` in main.js): the 25 locales mint.gg lists. Each item links to that
  locale's free-model library on mint.gg until localized versions of this page exist.

## Agent setup tooltip

Every agent in the top "Add Mint to" bar (row and phone menu) and every footer agent symbol has
`data-agent-setup="Name"`. Clicking copies that agent's setup prompt (`AGENT_PROMPT` in main.js)
and shows a small tooltip by the item: "Setup prompt copied / Paste it into Name to connect Mint."
Claude opens `CLAUDE_URL` (its connector dialog) and says so instead.

## Sign-in dialog (`#signin`)

Every "Sign in" button has `data-signin` and opens a native `<dialog>` with mint.gg's sign-in
content: Mint mark, "Welcome to Mint", Continue with Google, or, email + Continue. Escape, the ×
and a click on the backdrop close it; focus returns to the button. The ring field from the agents section
(`data-ring-field`, finer spacing, smaller ring) follows the cursor behind the card, softer toward the form. Email is checked for a valid format; nothing is sent yet (see TODO).

## Before launch (TODO)

- **Links.** Most product links are `#` placeholders: Create a model, Sign in, agent setup cards (Claude connector + "Copy prompt" per agent), Guides, Tools, Explore, Benchmark, Brandkit, X. `https://docs.mint.gg` is wired.
- **Images.** The free-model thumbnails (the 12 newest on mint.gg, linked to their pages; refresh them as the library grows) load from `https://mint.gg/...`. Copy them into `assets/img/` (or keep them on the same origin). Same-origin images also let you switch the CSS photo treatment (`.photo-dither`) to true canvas dithering.
- **Mock UI copy.** The hero prompt card, file card, scene outline, bounds table and agent terminal are illustrative. Check the numbers (file size, part counts, 0.240 m sphere) and the tool name `mint.create_model` against the real product, or keep them generic.
- **Sign in.** Wire the dialog's Continue with Google to Mint's OAuth start and the email form to Mint's sign-in endpoint (`initSignin` in main.js).
- **Language links.** Point the footer language menu at localized versions of this page once they exist.
- **OG image.** Add `og:image` once there's a share card.
