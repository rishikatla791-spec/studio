# The motion room (v2): how an effect is built

Every effect in `motion-library.html` is a **station**: a live stage that wears one project look, with a toolbar
(variants, Replay, Tune, How it's built) and a floating Tune panel (sliders, speed, frame step, interrupt, anatomy,
phone, motion off). The station is generic (`station.js`); each effect is one module, `effects/<id>.js`, plus
`effects/<id>.css`. The golden example is `effects/spring-switch.js`: copy its structure.

The physics come from `fx/motion/` (springs, followers, smoothing, velocity, scroll, pointer). Effects use it, never
ad hoc eases. The numbers behind it are in `references/motion-research/`: motion-physics.md (the physics and the
bar), sites-craft.md (ten craft studios, measured), sites-3d.md (seven 3D sites, measured), audit.md (why the first
thirty effects scored 1 to 2 out of 5).

## The module

```js
export const meta = {
  id: 'spring-switch',                  // the file name, kebab case
  title: 'Billing switch with a real spring',        // the station title
  chapter: 'springs',                   // weight | reveals | hand | springs | depth | transitions | worlds
  means: 'The price changed because you picked another plan.',   // what the motion tells people
  useFor: ['billing and plan switches', 'segmented controls'],
  notFor: ['tabs switched from the keyboard', 'a toolbar used all day'],
  seenIn: [{ site: 'Apple', url: 'https://www.apple.com/airpods-pro/', took: 'the measured numbers you used' }],
  look: { palette: 'ice-morning', type: 'dev' },      // a theme in themes.css and a type set in type-sets.css
  input: ['tap', 'drag', 'keys'],       // tap | drag | keys | pointer | scroll | time | swipe
  stage: { height: 'clamp(520px, 74svh, 780px)' },    // or { track: '420svh' } for a page-scale scroll story
  styles: true,                         // loads effects/<id>.css once
  params: [                             // 2 to 5 live sliders; value is the starting number
    { key: 'bounce', label: 'Bounce', min: 0, max: 0.4, step: 0.05, value: 0.1, hint: 'Earned by momentum.' },
    { key: 'duration', label: 'Pace', min: 0.2, max: 0.9, step: 0.05, value: 0.35, unit: 's' },
  ],
  variants: {                           // exactly three characters (never colours); only params change
    calm: { bounce: 0, duration: 0.6 },
    crisp: { bounce: 0.1, duration: 0.35 },          // the starting numbers must equal one variant
    playful: { bounce: 0.2, duration: 0.5 },
  },
  curve: (p) => ({ duration: p.duration, bounce: p.bounce }),   // optional: the spring drawn in Tune
  anatomy: (p) => [                     // an array, or a function of the current params
    { part: 'pill', label: 'Pill: spring 0.35 s, bounce 0.1', from: 0, to90: 140, to: 467 },
  ],                                    // part = the data-part="..." on the element; times in ms (optional)
  phone: 'What changes at 390 px with touch.',
  reduced: 'The designed still version, and how it keeps the meaning.',
  cost: 'What it costs: transform only, one spring, 1 draw call, and so on.',
};

export async function mount(stage, ctx) {
  // stage: an empty layer (position absolute, inset 0) inside the station's canvas. Put one root in it.
  // ctx: { params, clock, reduced, phone, need, base, motion, page, signal }
  //   params   frozen current values (keys from meta.params)
  //   clock    this station's clock. Everything that moves runs on it, so Tune's speed, pause and frame step work:
  //            motion.createSpring(x, { clock }), motion.createFollower(x, { clock }), motion.wait(clock, s, fn),
  //            clock.add((dt) => ...) for loops, motion.track(el, { clock, ... }) for scroll.
  //            Never requestAnimationFrame, setTimeout or setInterval for motion.
  //   reduced  true: render the designed still version (meta.reduced) and run no loops
  //   phone    true inside the 390 px phone preview
  //   need     need('three') -> the three.js r187 module (core only, no addons); need('gsap'), need('SplitText')...
  //            If you use GSAP, pause the timeline and drive it from the clock: clock.add((dt) => tl.time(tl.time() + dt))
  //   base     URL of the rishi folder, for images: new URL('../../library/motion/art/art-dune.webp', base)
  //   motion   the whole fx/motion core (see fx/motion/index.js)
  //   page     the page scroll instrument (on the library page and in try.html): page.velocity in px/s is only
  //            sampled while someone listens, so: const off = ctx.page.on(() => use(ctx.page.velocity)); off() in destroy
  //   signal   AbortSignal: pass { signal } to every addEventListener; the station aborts it on unmount
  //   content  null in the motion room; on a real site (fx/studio/use.js) the project's own words and items,
  //            in the shape the effect documents (products, panels...). Fall back to the sample content.
  return {
    update(params) {},      // new slider values: apply live, without remounting
    replay() {},            // optional: play it again (shows the Replay button)
    interrupt() {},         // optional: retarget mid-flight to prove it turns around with its speed
    destroy() {},           // stop springs, loops, observers, WebGL contexts. The station removes the DOM.
  };
}

export function code(params) {
  return { js: 'the technique itself with the current values', css: '...' };   // what "Copy code" gives
}
```

## The bar (motion-physics.md i2): every effect must

1. **Physics.** Use a named spring, follower or curve from `fx/motion`; anything driven by a hand is a spring or
   follower that keeps velocity, and can be interrupted mid-flight.
2. **Depth.** Three cues changing together (position, scale, shadow, light, focus, overlap), unless flat on purpose.
3. **Choreography.** One focal motion leads; followers come 60 to 120 ms later; stagger 6 to 20% of the item
   duration, total under 400 to 500 ms for UI. Parts overlap: nothing waits for the previous part to finish.
4. **It answers the person.** Pointer position and speed, scroll velocity, drag speed or the tap point change it,
   continuously, and then it settles. A trigger that plays the same canned animation every time is not enough.
5. **Three variants** that change character (calm, crisp, playful or names that fit), never colour.
6. **Two to five params** that define the feel, live in Tune.
7. **A real interface** with real copy, not boxes. Sample data says "sample".
8. **Says what it means**, what to use it for and what not (meta).
9. **Works at 390 px with touch**: no hover-only meaning, no trapped scroll, 44 px targets. Use container queries
   on your root (`container-type: inline-size`), because the station is a column on the page and 390 px in the
   phone preview.
10. **A designed reduced-motion version** that keeps the meaning (not just "nothing happens").
11. **Copy gives the technique** with the current values: springs and their numbers, the maths, the CSS.
12. **Idle life only where the thing is alive** (a world, a cursor, a field), and nothing runs while the station
    sleeps: `clock.paused` stops your loops for free if they are on the clock.

Plus **anatomy**: mark every moving part `data-part="name"` and list it in `meta.anatomy` with its spring and timing,
so the Anatomy overlay can outline it.

## Living on the page

The library page mounts a station when it comes within about a screen of the viewport, pauses its clock when it
leaves the screen and destroys it when it is far away (WebGL contexts are limited), then mounts it again on the way
back. So mount fast, clean up completely (`renderer.dispose()` and `renderer.forceContextLoss()` for WebGL), touch
nothing outside your stage (no position: fixed, no styles on html or body, no global listeners without `signal`), and
never trap the page scroll: a nested scroller lets the page take over at its ends.

## House rules

- No em dashes anywhere (use a colon, a comma or a full stop). Never the word "lavender" in copy. No star shapes.
- Colours only from the look's variables: `--bg --bg-2 --surface --surface-2 --well --ink --ink-body --ink-soft
  --ink-faint --line --line-strong --line-loud --brand --on-brand --brand-text --brand-soft --spark --on-spark
  --spark-text --solid --on-solid --accent --on-accent --ok --warn --bad` and `rgb(var(--shade) / a)`,
  `rgb(var(--glow) / a)`, shadows `--lift-1 --lift-2 --lift-3`. For canvas or WebGL read them with
  `getComputedStyle(stage).getPropertyValue('--brand')`. No hex or rgb() literals in your CSS.
- Fonts only from `--font-display`, `--font-text`, `--font-mono`.
- Every class in your CSS starts with one short prefix for your effect (`ss-` for spring-switch), plus `is-` states.
- Images: no photos of people. Use `assets/library/motion/art/art-{bloom,dune,night,orbit,prism,tide}.webp`
  (from `base`: `new URL('../../library/motion/art/art-dune.webp', ctx.base)`), `templates/previews/*.webp`, or draw
  your own (SVG, canvas, procedural WebGL). No downloads and no CDNs.
- No network calls, no paid APIs, no new vendor files.

## Using a motion on a project

`fx/studio/use.js` mounts any effect on any page without the station UI:
`useMotion(el, 'liquid-transition', { variant: 'calm', params: {...}, content: {...} })`. The element's own
`data-palette` and `data-type` give it the project's look. `fx/studio/proof.html` is a sample site that does exactly
this: every rebuilt effect must look right there too, in a look it was not designed in.

## Checks (run from the site-craft folder)

```
node --test tests/motion/core.test.mjs                        # the motion core
FX=<id> node --test tests/motion/effects.test.mjs             # your effect against this contract
python tests/motion/check_effect.py <id> --out <folder>       # desktop, phone and reduced passes in a real browser
python tests/motion/check_effect.py <id> --out <folder> --probe probe.js   # plus your own interaction probe
```

Open one effect by hand at `http://127.0.0.1:5240/identity/rishi/fx/studio/try.html?fx=<id>`
(`&phone=1` for the phone layout, `&reduced=1` for motion off). Never stop a server you did not start.
