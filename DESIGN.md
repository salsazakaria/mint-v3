# Mint design rules (for AI agents)

Read this before you design or write UI for Mint. Every value below is taken from this repo's code. Exact tokens are in `tokens.json`; the browsable version with live previews is the Mint Design System: https://claude.ai/artifact/VDNDG8tyKx9jebKKufy8co

## Non-negotiables

1. **Dark only, black & white.** Background `ink` #090909. Text `white`, `muted` #858585 or `dim` #5c5c5c. Visuals are greyscale.
2. **Mint red #f2412e is for the logo mark tile and the live dot only.** Never buttons, links, text, borders, backgrounds, charts or canvas effects.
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

## Copy

Sentence case. Buttons are 2–3 word verbs ("Build free", "Sign in", "Continue"). Numbers over adjectives ("5,000 free Credits", "about 5 minutes"). Meta lines joined with " · ". No emoji, no exclamation marks, no hype. FAQ, prices and Credit numbers must match mint.gg.

## Icons and imagery

Line icons on a 16px box, `stroke="currentColor"`, width 1.4–1.6, no fill. Pixel icons via `dot-icons.js`. Agent logos single-colour in `currentColor`. Films and photos are black & white, in the media frame; videos muted, `playsinline`, H.264 + poster.

## Motion

Default easing `cubic-bezier(0.22, 1, 0.36, 1)` (`--ease-out`); slides use `cubic-bezier(0.32, 0.72, 0, 1)`. Hovers 150ms; popovers 180–260ms; reveals 900ms (`data-reveal`: fade, 10px lift, 4px blur). Canvas effects (dither, ring/dash field, glow, pixel, M, topo) are black & white, one file each, pause off-screen and must have a `prefers-reduced-motion` still or off state. Every new animation needs a reduced-motion version.

## Before you finish

Check your work against this file: only listed colours, Geist 400 (600 on buttons), `-0.04em` headings, pills, hairlines, no red outside the logo, reduced motion handled. List anything that doesn't match.
