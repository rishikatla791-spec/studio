# Rishi studio: the complete plan for the brand identity

Started 2026-11-29. This is the build plan and the checklist. Every section is built, then checked against
"Consistency rules" and "Done means" below before the next one starts.

## The idea: Seven Lights

"Rishi" means seer. The Saptarishi, the seven sages, are the seven bright points of the Big Dipper, the stars people
have steered by for thousands of years; its two pointer stars lead the eye to the north star. The brand promise:
**"Find the way."** Rishi takes a loose idea and gives it a clear direction, then builds it by hand.

- His nine dark colours are the night (night, dusk, ink, abyss, void, indigo, ultra, plum, carbon).
- The soft colours are first light (`#F6F6FF` and the `--soft-*` scale).
- One point is always lit: the pointer star, Dubhe, in ember `#FF7A45` on every ground. It is the brand's
  "you are here". Pearl violet `#7359DB` stays the action colour, so the two never compete.

## Part 1. The mark (`mark/`)

| File | What it is |
|---|---|
| `mark/symbol.svg`, `symbol-night.svg` | the seven pearls at the real sky positions of the Saptarishi, joined by one hairline path; pearl size follows each star's real brightness; Dubhe is lit |
| `mark/symbol-dots.svg` | the same without the line, for sizes under 48px wide |
| `mark/wordmark.svg`, `wordmark-night.svg` | "rishi" in Bricolage Grotesque 600, outlined; the dots of both i's are pearls, the second one lit |
| `mark/lockup.svg`, `lockup-night.svg` | symbol + wordmark side by side |
| `mark/lockup-stacked.svg` | symbol above wordmark |
| `mark/app-icon.svg` (+ 512/192/180 PNG) | symbol on a night rounded square |
| `mark/favicon.svg`, `favicon-32.png`, `favicon-16.svg/png`, `favicon.ico` | 32px: the dots-only cut on night; 16px: the two pointer stars (Dubhe lit, Merak) on night |
| `mark/build_mark.py` | the generator: geometry from star coordinates, so the mark can be rebuilt exactly |

Rules: clear space = two Dubhe diameters (0.36 x the lockup's height) on every side; minimum widths 24px
(symbol-dots), 64px (symbol with line), 112px (lockup);
never recolour other pearls, never add a glow, never rotate, never draw a star shape, never stretch.

## Part 2. The signature: the seven dots (`seven.css`, `seven.js`)

| Piece | Markup | Behaviour |
|---|---|---|
| Loader | `<span class="sv-loader" data-verbs data-seven-loader>` + `.sv-sky` + `.ln-verb-word` | the seven pearls light one by one along the Dipper path, the brand words rotate beside it |
| Chapter marker | `<span class="sv-count" data-n="3">` | the Dipper drawn up to star n: "chapter 3 of 7"; 7 lights Dubhe |
| Divider | `<hr class="sv-rule">` | a hairline that starts with one ink pearl |
| Bullet list | `<ul class="sv-list">` | pearls as bullets |
| Progress | `<ol class="sv-steps" data-step="4">` | any number of steps as pearls on a line; done steps ink, the current one pearl violet |
| Mark element | `<span class="sv-mark" data-seven-mark>` (or `="dots"`), or `<use href="mark/sprite.svg#symbol">` | the symbol anywhere in a page |

All of them respect reduced motion (show the finished state) and pause off screen.

## Part 3. The brand book (`index.html`, `book.css`, `book.js`)

Seven chapters, one per pearl, on the light `#F6F6FF` page (the showcase stays light so palettes read). Dark night
panels appear as framed spreads inside the light page, never as the page background.

0. **Cover**: the symbol large, the wordmark, "Find the way.", a quiet constellation field.
1. **The idea**: the story in one spread (seer, seven sages, pointer stars, first light); the promise; three values
   (clarity, craft, calm); the voice in one line each.
2. **The mark**: the symbol built from real star positions (construction overlay with coordinates and magnitudes),
   wordmark, lockups, clear space, minimum sizes, on light and night, app icon and favicon, misuse (six don'ts).
3. **Colour**: night to first light. The whole collection, open: every family, every step; the nine darks (kept exactly) as the night family; the soft scale; text, line and state colours;
   pairings with contrast ratios; the full families for every colour (the existing palette, nothing removed).
4. **Type**: Bricolage Grotesque, Plus Jakarta Sans, Geist Mono; the scale set as real editorial spreads; numbers;
   rules (sentence case, tight display, 70 characters per line, one accent word only when it means something).
5. **Signature and system**: the seven dots in use (loader, markers, rule, list, steps); the grid (12 columns,
   margins, spacing scale); shape (radii), depth (the three lifts), icons (the 67-icon sprite); components summary with
   a link to the full components reference.
6. **Motion and voice**: the two springs and the timing table; the signature moves (pearls lighting, words rising,
   the curtain); the voice (do and don't), the spinner words and finishing lines, the copy rules.
7. **In the world**: seven applications, drawn in HTML: website hero, business card (front and back), social post,
   app screen, slide, email signature, browser tab and app icon.

Appendix: files and how to start a page; links to `components.html` (the full component reference, formerly the
showcase), `motion-gallery.html`, `orb-demo.html`, `templates/`.

## Part 4. Templates for every future design (`templates/`)

- `templates/landing.html`: a complete landing page built only from the system (nav, hero, logos row, features,
  steps, quote, pricing, FAQ, call to action, footer). Copy it to start any site.
- `templates/social-post.html`: 1080x1080 and 1080x1350 frames for posts.
- `templates/slide.html`: a 1920x1080 slide set (title, section, content, quote, end).
- `templates/business-card.html`: print-ready 85x55mm front and back.
- `templates/portfolio.html` and `templates/case-study.html`: a personal site with five projects that open in place, and
  one project told from brief to result (sticky story, before and after slider).
- `templates/deck.html`: a 12-slide proposal deck with overview, present mode (`?present=1`) and print at 1920x1080.
- `templates/story.html`: five 1080x1920 story frames with safe zones and export (`?export=1&n=`).
- `templates/newsletter.html`: an email-safe 600px newsletter (tables, inline styles, dark mode).
- `templates/letterhead.html`: A4 letterhead, invoice and compliment slip, print and PDF ready.
- `templates/dashboard.html`: a client portal, light and dark, with every app state.
- `404.html`, `imagery.html`, `voice.html`: the wrong-turn page and the two guides beside the book.

## Part 5. Docs and wiring

- `references/identity-rishi.md` in site-craft: the mark, the seven dots, the colour collection, the chapters,
  the templates; the old rules kept where still true.
- `SKILL.md`: point to the brand book, the mark files and the templates.
- `tokens.css` comments updated (dark pages on-brand; only the showcase stays light); new tokens added, none removed:
  `--first-light`, `--pearl`, `--ember`, `--sv-*`.

## Consistency rules (checked on every section)

1. Page ground `#F6F6FF`; alternate bands `#EDECFF`; night panels framed inside the page with 28px radius.
2. His nine colours written exactly; nothing removed from `palette.css` or `tokens.css`.
3. Display type Bricolage Grotesque 600, tracking -0.035em at 56px tightening to -0.04em at hero size (64 to 156px), and 0.01em looser when light on dark; text Plus Jakarta Sans 400/500; labels
   Geist Mono 12px, written in sentence case and shown in caps (+0.08em). Sentence case everywhere else; curly quotes.
4. Every chapter opens the same way: the chapter marker (n of 7 lit), the chapter number and name in mono, a display
   headline, a lede of at most two lines. Layouts inside chapters vary (spreads, splits, grids), openers never do.
5. Colours are a collection, not a placement rule: any ground, button and accent per project, checked for contrast. No star shapes, no glows on the mark, no gradient text.
6. Spacing from the 4px scale (4, 8, 12, 16, 24, 32, 48, 64, 96, 128). Grid 12 columns, 24px gutter, max 1200px.
7. Copy: no em dashes, no "lavender" in visible copy, sample data labelled "sample".
8. Motion: springs from tokens only; everything pauses off screen; reduced motion shows the finished state.

## Done means

- `check_page.py` at 1440, 1024, 390 and 320: no blocking problems (errors, overflow, blank sections).
- Every chapter reviewed as a 1440 screenshot and a 390 screenshot.
- Every text pair at 4.5:1 or better (3:1 for large display text).
- An independent design review read the screenshots and its real findings were fixed.

## Version 2.1 (2026-12-08): signature motion

Built from the motion Rishi's friend shipped (mahoraga `references/motion.md`), set in Seven Lights: `motion.css` and
`motion.js`. Six moves, used across the book, the components page, the motion gallery and the landing template:
reveals that rewind (`data-reveal`), words that rise, the held cover with the next sheet sliding over it (`.sv-stick`
+ `.sv-over`, 132px corners), pages that rise (bar named `sv-bar`), open in place (`data-open` + `.sv-panel`), and the
sky fills (`.sv-gallery`, `[data-chapter-count]`). Plus reading lines (`.sv-read`). The old orbit gallery, card morph
and hover list are replaced. Template previews re-shot at 1440 by 900 so no frame crops them. No smooth scroll.
Checked at 1440, 1280, 1024, 390 and 320, with reduced motion, by Playwright.

## Version 2.2 (2026-12-09): every page a brand would need

Nine new pages, built from the same tokens and motion: portfolio, case study, deck, story frames, newsletter,
letterhead with invoice and slip, dashboard, 404, and the imagery and voice guides. `components.html` rebuilt with
every component and state, orbs removed (the old page is kept as `components-v1.html`). The book's appendix now links
every template and guide in three groups, the cover lights Dubhe last, and an ending panel mirrors the cover. Fixes
from an independent design review: exact-colour rings only where they mean something, first light named in the core
bar, all twelve families behind one button, misuse tiles struck through, phone cover with the title first. Label dots
are flat pearls, never orbs. Every page checked at 1440, 390 and 320, with reduced motion, no console errors and no
sideways overflow.
