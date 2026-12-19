# Mint design system (for any AI agent or designer)

Mint (mint.gg) is an AI agent for creating and refining 3D models, worlds, materials and asset packs, in the browser or through agents. This file is the complete, self-contained design system: give it to any AI agent (Claude, ChatGPT, Cursor, or any other tool) before it designs a page, UI, slide deck or graphic for Mint. Exact values are in `tokens.json` next to this file.

- This file: https://raw.githubusercontent.com/salsazakaria/mint-v3/main/DESIGN.md
- Tokens: https://raw.githubusercontent.com/salsazakaria/mint-v3/main/tokens.json
- Live site (the reference): https://mint-v3.netlify.app
- Browsable version with live previews, for Claude users: https://claude.ai/artifact/VDNDG8tyKx9jebKKufy8co

Every value below comes from the live site's code, except the Slides section, which comes from the 2026 brand book deck.

## Non-negotiables

1. **Dark only, black & white.** Background `ink` #090909. Text `white`, `muted` #858585 or `dim` #5c5c5c. Visuals are greyscale.
2. **Mint red #f2412e is for the logo mark tile and the live dot only.** Never buttons, links, text, borders, backgrounds, charts or canvas effects. (Decks allow one red phrase on a cover: see Slides.)
3. **Geist at regular weight (400).** Headings h1–h3 use `letter-spacing: -0.04em` (global). Only button text is semibold (600).
4. **Two-tone headlines**: white statement, `text-muted` second line.
5. **Pills and hairlines**: buttons, chips and the prompt field are `rounded-full`; structure is 1px `border-line` (#212121), not shadows or fills.
6. **Use existing classes and tokens.** No new colours, sizes, radii or one-off components. If something is missing, use the nearest token and say so in your PR.

## Tokens (Tailwind names in `assets/css/tailwind.css` @theme)

| Token | Value | Use |
| --- | --- | --- |
| `ink` | #090909 | page background |
| `panel` | #0d0d0d | panels, dialog cards |
| `raised` | #111111 | toggle track, tooltips, hover fill of grid cells |
| `line` / `line-strong` | #212121 / #2a2a2a | hairlines / input, dialog and composer borders |
| `muted` | #858585 | body text, grey headline line, nav links (5.4:1) |
| `dim` | #5c5c5c | meta only: numbers, mono labels, placeholders (2.98:1, never for text people must read) |
| `mint` | #f2412e | logo tile, live dot |

Literal greys used by components (from styles.css): field #121212, control #141414, hover fill #181818, media border #181818, control border #262626, hover border #3a3a3a, light text #d9d9d9.

**Type**: body 15px/24px `muted`, `letter-spacing: 0.01em`. Hero h1 `text-3xl md:text-[42px] leading-[1.15]`; section h2 `text-[30px] leading-[41.25px]`; h3 `text-2xl` (24px) or `text-xl` (20px); lead `text-lg`; small 14, caption 13, micro 12. Mono (Geist Mono): uppercase eyebrows 12px `tracking-[0.12em]`, tags 11px `0.06em`, all `text-dim`.

**Layout**: section container `mx-auto max-w-[1376px] px-6 md:px-12`; sections `border-t border-line py-24 md:py-32`; nav 72px sticky.

**Radius**: pills `rounded-full`; media `rounded-[7.6px]`; inputs/menus `rounded-lg` (8px); small items `rounded-md` (6px); dialogs `rounded-[12px]`; composer 20px.

## Components (classes live in `assets/css/styles.css`)

| Need | Use |
| --- | --- |
| Main action | `btn btn-primary` (white pill, black 14px semibold text; one per view) |
| Other actions | `btn btn-secondary` (#141414, #262626 border) |
| Text link with arrow | `link-arrow` with a `.ring` span |
| Headline | `<h2 class="text-[30px] font-normal leading-[41.25px] text-white">Statement<br /><span class="text-muted">grey line</span></h2>` |
| Prompt | `.prompt-input` (h-12 pill, `pl-[52px]`) + `.prompt-plus` + `btn-primary h-12 px-5`; chips `.prompt-chip` |
| Long prompt | `.composer` (20px radius) + `.composer-tool` |
| Two views toggle | `.seg` / `.seg-sm`, `.seg-thumb`, `.seg-btn[aria-selected]`, `.seg-note` |
| Grid of cards | 1px `line` grid, cells `bg-ink p-6 md:p-8 hover:bg-raised` + `corner-card` |
| Plans / packs | `.price-card` (+ `.is-featured`), `.price-tag`, `.price-feats`, `.price-alt` |
| FAQ | `details.faq` + `.faq-icon`, rows `border-b border-line` |
| Media | `rounded-[7.6px] border border-[#181818] overflow-hidden aspect-video`, greyscale |
| Modal | the sign-in `<dialog class="signin">` pattern only |

Focus: always `outline: 2px solid #fff` with 2–3px offset. Hover: text `muted` → white, fills one step lighter, borders to #3a3a3a; primary button opacity 0.85.

## Icons and imagery

Line icons on a 16px box, `stroke="currentColor"`, width 1.4–1.6, no fill. Pixel icons via `dot-icons.js`. Agent logos single-colour in `currentColor`. Films and photos are black & white, in the media frame; videos muted, `playsinline`, H.264 + poster.

## Motion

Default easing `cubic-bezier(0.22, 1, 0.36, 1)` (`--ease-out`); slides use `cubic-bezier(0.32, 0.72, 0, 1)`. Hovers 150ms; popovers 180–260ms; reveals 900ms (`data-reveal`: fade, 10px lift, 4px blur). Canvas effects (dither, ring/dash field, glow, pixel, M, topo) are black & white, one file each, pause off-screen and must have a `prefers-reduced-motion` still or off state. Every new animation needs a reduced-motion version.

## Voice

Plain, confident, concrete. Sentence case. Buttons are 2–3 word verbs ("Build free", "Sign in", "Continue"). Numbers over adjectives ("5,000 free Credits", "about 5 minutes", "548 parts"). Meta lines joined with " · " ("Billed monthly · cancel anytime"). No emoji, no exclamation marks, no hype. FAQ, prices and Credit numbers must match mint.gg.

Examples: hero "Production-ready 3D, made in your browser"; chat "Create a 3D model — Describe the model and watch it build in your browser. A build usually takes about 5 minutes. Your first build is free, no account needed."; dialog "Welcome to Mint — Sign in or create an account to get started."

## Logo

A pixel "m" on a 5×4 grid of squares, plus a pixel wordmark. Always white on a mint #f2412e rounded tile (28px tile / 6px radius in the nav, 36/9 in the footer, 48/12 in dialogs), or white on black. The 1200×630 share image is a full mint field with the small white mark centred. Never recolour, outline, stretch or place the mark on a photo. Files: `assets/img/logo-m.svg` (mark), `assets/img/favicon.svg` (icon), the wordmark SVG inline in `index.html`, `assets/img/og.png`.

## Slides (presentations, from the 2026 brand book deck)

Decks follow the brand book's slide style. Canvas 1920 × 1080; pure black #000000 ground (light variant: white) ; Geist and Geist Mono.

**The frame** (every content slide):
- Header bar 0–100px with a 1px hairline at y = 100, cells divided at x = 92, 335, 520, 1585, 1720, 1828.
- Cell 1 (92–335): deck name ("Brandbook") in Geist 26px on a #1f1f1f fill (#cccccc on light slides). Cell 2: section name in Geist Mono 26px. Right cells: year and page number, Geist Mono 26px. Labels at y ≈ 33.
- Full-height rails at x = 92 and x = 1828, a footer hairline at y = 980, small "+" crosshairs where they cross. Hairlines ≈ #2a2a2a on black.
- Split layout: visual panel 92–841 (hairline at x = 841), text from x = 927.

**Type**: cover headline 108px/108px; section-divider title 260px/230px; section number Geist Mono 560px in #bebebe ("01"–"05", slashed zero); content title 96px/100px two-tone (white, then #bebebe); body 26px with 68px line height in #9b9b9b, ~820px wide; mono tags 24px/50px ("[ mint.gg ]  [ Brand Guideline ]  [ 2026 ]"). Headings ≈ -0.03em letter spacing.

**Slide types**:
| Type | Layout |
| --- | --- |
| Cover | No frame. Logo tile + wordmark top-left; 3-line headline left (last phrase may be mint red, e.g. "3D models"); 2-line mono subline near the bottom; greyscale pixel/ASCII dither visual on the right. |
| Section divider | No frame. 108px square-cornered mint tile top-left with a mono tagline beside it; two-line title bottom-left; giant mono number bottom-right; bracket tags under the title. |
| Content split | Frame. Visual left (dither, ASCII art, greyscale render, or the logo tile on a dot pattern); two-tone title at (927, 264); paragraph below. |
| List | Frame. Title top-left; rows of mono number, white name (~44px) and grey description, ~190px apart. |
| Swatches | Frame. Full-bleed colour bars to the right edge, name left and hex right in Geist semibold caps. |
| Specimen | No frame. One giant word or glyph ("GEIST", "Aa") with details below; light or dark. |
| Brand sheet | Three tall poster columns, mono bracket labels, uppercase Geist Mono headlines, swatch/logo rows. |

**Colour on slides**: neutrals (black, white, #bebebe, #9b9b9b, Midnight Void #0f0f11, Cloud Cleave #f6f6f6, #fcfbfd). Mint red #f2412e ("Sol Blaze") for the logo tile, logo-only red slides, and at most ONE phrase on a cover or poster. Never red titles on content slides, red body text or red charts. Light slides: white ground, black/#1e1e1e type, #565656 secondary, #cccccc first header cell.

**Slides vs. site**: slides use #000, the site #090909; slides may have one red cover phrase, the site never has red text. The brand book's "#EE1B0F" label is a typo: use #F2412E.

## Before you finish

Check your work against this file: only listed colours, Geist 400 (600 on buttons), `-0.04em` headings, pills, hairlines, no red outside the logo (slides: plus one cover phrase), reduced motion handled; for slides, the frame, header cells and type sizes above. List anything that doesn't match.
