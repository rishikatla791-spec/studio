# Rishi · brand identity

The reference for every frontend, landing page and design Rishi makes: colours, palettes, type, icons,
components, motion, the 3D pearl orb and the brand's own words.

## See it

```bash
python -m http.server 5240 --bind 127.0.0.1
```

Then open:

- `http://localhost:5240/index.html`: the full showcase
- `http://localhost:5240/motion-gallery.html`: the motion effects
- `http://localhost:5240/orb-demo.html`: the 3D orb

## Use it on a page

```html
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="palette.css">
<link rel="stylesheet" href="brand.css">
<script src="brand.js" defer></script>
```

Add `orb.css` and `orb.js` for the 3D orb, and `motion-plus.css` and `motion-plus.js` for the extra effects. Icons
come from the sprite: `<svg class="ln-i"><use href="icons.svg#i-search"/></svg>`.

## Files

| File | What it is |
|---|---|
| `tokens.css` | every colour, role, radius, shadow, spring and easing token |
| `palette.css`, `palette.js` | a full 11-step family for every colour, his exact colour marked |
| `brand.css`, `brand.js` | buttons, search, fields, switch, chips, badges, nav, cards, 2.5D tilt, notes, terminal, toast, spinner words, reveals, page transitions |
| `orb.css`, `orb.js` | the live 3D orb and the small pearl mark |
| `motion-plus.css`, `motion-plus.js` | 13 effects: scramble, roll, shine, odometer, ink, marquee, iris, stack, hscroll, story, morph, peek, split |
| `icons.svg` | the icon sprite |
| `library-bridge.css` | dresses the older site-craft component library in this identity |
| `docs/identity-rishi.md` | the full rules: colours, type, every component with markup, motion, words, checklist |
| `tools/brand_palette.py` | rebuilds `palette.css` and `palette.js` (`python tools/brand_palette.py`) |

## The rules that never break

- His nine colours are exact, every time: `#020921 #080D23 #0B1020 #040515 #01011A #02024A #04037A #26141D #0C0C0C`.
- Light pages use `#F6F6FF`, with `#EDECFF` for alternate sections. Dark pages built on his nine colours are on-brand
  too. The showcase page itself stays light, so every palette stays readable.
- The soft colours (`--soft-*`) are the main colour. Use the word "lavender" sparingly.
- No star or spark shapes anywhere. The mark is the 3D pearl.
- Fonts: Bricolage Grotesque (display), Plus Jakarta Sans (text), Geist Mono (labels and numbers).
- Loaders use the brand's own words ("Gathering the light…"), never just "Loading…".

The working copy lives in the site-craft skill (`~/.claude/skills/site-craft/assets/identity/rishi/`). This repo is
a snapshot of it.
