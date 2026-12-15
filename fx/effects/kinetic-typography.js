/* fx/effects/kinetic-typography.js: a big headline whose letters spring in one by one, rising, rotating and
 * overshooting, while a few of them flicker through other glyphs and little shapes before they land
 * (reel 1, #7: "Great for big headlines", the GSAP home page demo). Hover or tap a letter to make it jump.
 * Built with GSAP SplitText. Enter on the focused headline replays. */

const LINES = ['Animate', 'anything'];
const STAGGER = 0.05;              /* s between letters */
const RISE = 0.75;                 /* s for the rise and overshoot */
const SPIN = 1.15;                 /* s for the rotation to settle (elastic) */
const SWAP_STEP = 0.1;             /* s each stand-in glyph or shape shows */
const START_TILT = 38;             /* deg, max random start rotation */
const JUMP_UP = 0.3;               /* em a hovered letter jumps */
const JUMP_TILT = 16;              /* deg of wiggle */
const ORN_SQUIG_AT = 9;            /* the y of anything */

/* index (across both lines) -> what the letter flickers through before it lands */
const SWAPS = {
  1: ['a', 'ring', 'n'],
  4: ['aster', 'flower', '%'],
  10: ['bolt', '/'],
  12: ['squiggle', '!'],
  14: ['ring', '9'],
};

const SHAPES = {
  flower: '<svg viewBox="0 0 100 100"><g fill="var(--kt-a)"><path d="M50 50 C50 20 62 6 80 8 C82 30 70 46 50 50Z"/><path d="M50 50 C80 50 94 62 92 80 C70 82 54 70 50 50Z" fill="var(--kt-b)"/><path d="M50 50 C50 80 38 94 20 92 C18 70 30 54 50 50Z"/><path d="M50 50 C20 50 6 38 8 20 C30 18 46 30 50 50Z" fill="var(--kt-b)"/></g></svg>',
  aster: '<svg viewBox="0 0 100 100"><g stroke="var(--kt-a)" stroke-width="13" stroke-linecap="round"><path d="M50 14V86"/><path d="M18 32L82 68"/><path d="M18 68L82 32"/></g></svg>',
  squiggle: '<svg viewBox="0 0 100 100"><path d="M14 30 L34 16 L40 44 L62 28 L66 58 L88 44 L86 76" fill="none" stroke="var(--kt-b)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  bolt: '<svg viewBox="0 0 100 100"><path d="M60 6 L22 58 H46 L36 94 L80 38 H54Z" fill="var(--kt-a)"/></svg>',
  ring: '<svg viewBox="0 0 100 100"><circle cx="50" cy="56" r="26" fill="none" stroke="var(--kt-b)" stroke-width="13"/></svg>',
};

const css = `
.fxkt-wrap { position: absolute; inset: 0; display: grid; place-items: center; padding: 6cqmin; }
.fxkt-head { position: relative; margin: 0; font: 700 min(15cqw, 29cqh)/.95 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif;
  letter-spacing: -.02em; color: var(--fx-ink); cursor: default; user-select: none; -webkit-user-select: none; border-radius: 12px; touch-action: manipulation; }
.fxkt-line { display: block; position: relative; white-space: nowrap; }
.fxkt-line + .fxkt-line { padding-left: 1.05em; }
.fxkt-ch { display: inline-block; position: relative; will-change: transform; }
.fxkt-sw { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; color: var(--kt-a); }
.fxkt-sw svg { width: .78em; height: .78em; overflow: visible; }
.fxkt-orn { position: absolute; width: .42em; height: .42em; pointer-events: none; }
.fxkt-orn svg { width: 100%; height: 100%; overflow: visible; }
.fxkt-orn.is-flower { left: -.06em; top: -.26em; }
.fxkt-orn.is-squig { right: -.34em; bottom: -.12em; width: .36em; height: .36em; }
`;

/* ------------------------------------------------------------------ colour helpers */
const toRgb = (h) => { const n = parseInt(h.replace('#', '').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (r) => '#' + r.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
function rotateHue(hex, deg) {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2; const d = mx - mn;
  if (!d) return hex;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + deg + 720) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  const seg = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
  return toHex(seg.map((v) => (v + m) * 255));
}
/* a second colour: the accent's complement, pulled toward the ink until it reads on the ground */
function second(c, mix, contrast) {
  let out = rotateHue(c.accent, 150);
  for (let t = 0.15; contrast(out, c.bg) < 3 && t < 1; t += 0.15) out = mix(rotateHue(c.accent, 150), c.ink, t);
  return out;
}

/* ------------------------------------------------------------------ a clock: speed + frame counting for every tween */
function makeClock(gsap, frames, speed0) {
  const live = new Set(); let speed = speed0; let ticking = false;
  const tick = () => {
    live.forEach((a) => { if (!a.parent || a.totalProgress() >= 1) live.delete(a); });   /* done, killed or overwritten */
    if (live.size) frames.count++; else { gsap.ticker.remove(tick); ticking = false; }
  };
  return {
    add(a) { a.timeScale(speed); live.add(a); if (!ticking) { ticking = true; gsap.ticker.add(tick); } return a; },
    setSpeed(s) { speed = s; live.forEach((a) => a.timeScale(s)); },
    running: () => [...live].some((a) => a.parent && a.isActive()),
    kill() { live.forEach((a) => a.kill()); live.clear(); gsap.ticker.remove(tick); ticking = false; },
  };
}

/* ------------------------------------------------------------------ build */
function build(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxkt-wrap';
  const tag = ctx.mini ? 'div' : 'h2';
  const label = 'Animate anything';
  const interactive = ctx.mini ? '' : ` tabindex="0" role="button" aria-label="${label}. Press Enter to replay the headline."`;
  wrap.innerHTML = `<${tag} class="fxkt-head"${interactive}>
      ${LINES.map((l) => `<span class="fxkt-line" aria-hidden="true">${l}</span>`).join('')}
      <span class="fxkt-orn is-flower" aria-hidden="true">${SHAPES.flower}</span>
      <span class="fxkt-orn is-squig" aria-hidden="true">${SHAPES.squiggle}</span>
    </${tag}>`;
  stage.append(style, wrap);
  return { style, wrap, head: wrap.querySelector('.fxkt-head'), lineEls: [...wrap.querySelectorAll('.fxkt-line')], orns: [...wrap.querySelectorAll('.fxkt-orn')] };
}

function paintVars(wrap, c, ctx) {
  wrap.style.setProperty('--kt-a', c.accent);
  wrap.style.setProperty('--kt-b', second(c, ctx.mix, ctx.contrast));
}

const glyphHTML = (g) => (SHAPES[g] ? SHAPES[g] : `<span>${g}</span>`);

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const SplitText = await ctx.need('SplitText');
  if (document.fonts && document.fonts.ready) await document.fonts.ready;

  const ui = build(stage, ctx);
  paintVars(ui.wrap, ctx.colors, ctx);
  const splits = ui.lineEls.map((el) => SplitText.create(el, { type: 'chars', charsClass: 'fxkt-ch', aria: 'none' }));
  const chars = splits.flatMap((s) => s.chars);
  chars[0].append(ui.orns[0]);                       /* the pinwheel sits on the A, the squiggle under the y */
  chars[ORN_SQUIG_AT].append(ui.orns[1]);
  const overlays = new Map();
  Object.keys(SWAPS).forEach((i) => {
    const ov = document.createElement('span'); ov.className = 'fxkt-sw'; ov.style.visibility = 'hidden';
    chars[i].append(ov); overlays.set(Number(i), ov);
  });

  const clock = makeClock(gsap, ctx.frames, ctx.speed);
  let intro = null; let swapsDone = 0; let jumps = 0; let done = false;

  const restAll = () => {
    gsap.set(chars, { clearProps: 'transform,opacity,color' });
    gsap.set(ui.orns, { clearProps: 'transform,opacity' });
    overlays.forEach((ov) => { ov.style.visibility = 'hidden'; ov.innerHTML = ''; });
  };

  /* one letter's flicker: hide the glyph, show each stand-in in turn, then land on the real letter */
  const addSwap = (tl, i, at) => {
    const ov = overlays.get(i); const seq = SWAPS[i]; const ch = chars[i];
    tl.call(() => { ch.style.color = 'transparent'; ov.style.visibility = 'visible'; ov.innerHTML = glyphHTML(seq[0]); }, null, at);
    seq.slice(1).forEach((g, k) => tl.call(() => { ov.innerHTML = glyphHTML(g); }, null, at + SWAP_STEP * (k + 1) + RISE * 0.35));
    const land = at + SWAP_STEP * seq.length + RISE * 0.35;
    tl.call(() => { ov.style.visibility = 'hidden'; ov.innerHTML = ''; ch.style.color = ''; swapsDone++; }, null, land);
    tl.fromTo(ch, { scale: 1.3 }, { scale: 1, duration: 0.45, ease: 'back.out(3)', immediateRender: false }, land);
  };

  const play = () => {
    clock.kill(); restAll(); swapsDone = 0; done = false;
    if (ctx.reduced) { swapsDone = overlays.size; done = true; return; }
    const tl = gsap.timeline({ onComplete: () => { done = true; } });
    gsap.set(chars, { yPercent: 115, opacity: 0, scale: 0.45, rotation: () => gsap.utils.random(-START_TILT, START_TILT), transformOrigin: '50% 90%' });
    gsap.set(ui.orns, { scale: 0, rotation: -90, opacity: 0 });
    tl.to(chars, { yPercent: 0, opacity: 1, scale: 1, duration: RISE, ease: 'back.out(2.2)', stagger: STAGGER }, 0);
    tl.to(chars, { rotation: 0, duration: SPIN, ease: 'elastic.out(1.1, 0.42)', stagger: STAGGER }, 0);
    overlays.forEach((_, i) => addSwap(tl, i, i * STAGGER));
    tl.to(ui.orns, { scale: 1, rotation: 0, opacity: 1, duration: 0.7, ease: 'back.out(2.6)', stagger: 0.12 }, chars.length * STAGGER * 0.8);
    intro = clock.add(tl);
  };

  const jump = (ch) => {
    if (ctx.reduced || !ch || (intro && intro.isActive()) || gsap.isTweening(ch)) return;
    jumps++;
    const tilt = gsap.utils.random([-1, 1]) * JUMP_TILT;
    const tl = gsap.timeline();
    tl.to(ch, { y: `-${JUMP_UP}em`, scale: 1.12, rotation: tilt, duration: 0.16, ease: 'power3.out' })
      .to(ch, { y: 0, scale: 1, duration: 0.75, ease: 'elastic.out(1.2, 0.35)' })
      .to(ch, { keyframes: { rotation: [-tilt * 0.7, tilt * 0.4, -tilt * 0.15, 0] }, duration: 0.55, ease: 'power2.out' }, 0.16);
    clock.add(tl);
  };

  const onOver = (e) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') jump(e.target.closest('.fxkt-ch')); };
  const onDown = (e) => { if (e.pointerType !== 'mouse') jump(e.target.closest('.fxkt-ch')); };
  const onKey = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); } };
  ui.head.addEventListener('pointerover', onOver);
  ui.head.addEventListener('pointerdown', onDown);
  ui.head.addEventListener('keydown', onKey);

  play();

  return {
    replay: play,
    setSpeed: (s) => clock.setSpeed(s),
    setColors: (c) => paintVars(ui.wrap, c, ctx),
    state: () => ({ done, running: clock.running(), chars: chars.length, swaps: overlays.size, swapsDone, jumps, text: LINES.join(' ') }),
    destroy: () => {
      clock.kill();
      ui.head.removeEventListener('pointerover', onOver);
      ui.head.removeEventListener('pointerdown', onDown);
      ui.head.removeEventListener('keydown', onKey);
      splits.forEach((s) => s.revert());
      ui.wrap.remove(); ui.style.remove();
    },
  };
}
