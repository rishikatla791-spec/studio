/* fx/effects/glitch.js: a heavy word with RGB-split copies; in a burst, horizontal slices jump sideways for a
 * few frames and coloured bars flash, then it settles clean (reel 1, #10: "For edgy brands").
 * Bursts run on mount, on hover or tap, on Enter, and on Replay. Each burst lasts about 600ms; nothing loops. */

const WORD = 'GLITCH';
const BURST = 620;           /* ms per burst at 1x */
const STEP = 55;             /* ms between glitch frames (it should look choppy, not smooth) */
const SLICES = 5;            /* slice layers */
const MAX_SHIFT = 0.16;      /* em, largest sideways jump of a slice */
const RGB_SHIFT = 0.07;      /* em, largest RGB split during a burst */
const REST_SPLIT = 0.022;    /* em, the tiny split shown when motion is off */
const BARS = 3;
const MINI_REPEAT = 1700;    /* ms between bursts in the card preview */
const MINI_BURSTS = 3;
const CLEAN_CHANCE = 0.22;   /* odds a frame inside the burst shows the clean word, which makes it flicker */

const css = `
.fxgl-wrap { position: absolute; inset: 0; display: grid; place-items: center; }
.fxgl-word { all: unset; position: relative; display: block; cursor: pointer; border-radius: 10px; touch-action: manipulation;
  font: 700 min(17cqw, 36cqh)/1 'Bricolage Grotesque', 'Arial Black', 'Helvetica Neue', system-ui, sans-serif; letter-spacing: -.01em; text-transform: uppercase; }
.fxgl-word:focus-visible { outline: 2px solid var(--fx-accent); outline-offset: 8px; }
.fxgl-l { display: block; white-space: nowrap; padding: 0 .04em; -webkit-text-stroke: .035em currentColor; }
.fxgl-main { position: relative; color: var(--fx-ink); }
.fxgl-c1, .fxgl-c2 { position: absolute; inset: 0; }
.fxgl-c1 { color: var(--fx-accent); }
.fxgl-c2 { color: var(--gl-b); }
.fxgl-slice { position: absolute; inset: 0; background: var(--fx-bg); visibility: hidden; }
.fxgl-slice > .fxgl-l { color: var(--fx-ink); -webkit-text-stroke-color: var(--fx-ink); text-shadow: -.05em 0 var(--fx-accent), .05em 0 var(--gl-b); }
.fxgl-bar { position: absolute; height: .07em; background: var(--fx-accent); visibility: hidden; }
.fxgl-bar:nth-of-type(2n) { background: var(--gl-b); }
.fxgl-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
`;

/* ------------------------------------------------------------------ colour */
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
/* the second split colour: the accent's complementary hue, mixed toward the ink until it reads on the ground */
function complement(c, mix, contrast) {
  const opp = rotateHue(c.accent, 180);
  let out = opp;
  for (let t = 0.15; contrast(out, c.bg) < 2.6 && t < 1; t += 0.15) out = mix(opp, c.ink, t);
  return out;
}

function build(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxgl-wrap';
  const tag = ctx.mini ? 'div' : 'button';
  const attrs = ctx.mini ? 'aria-hidden="true"' : 'type="button" aria-label="Glitch. Press to run a glitch burst."';
  const l = `<span class="fxgl-l">${WORD}</span>`;
  wrap.innerHTML = `<${tag} class="fxgl-word" ${attrs}>
    <span class="fxgl-c2" aria-hidden="true">${l}</span><span class="fxgl-c1" aria-hidden="true">${l}</span>
    <span class="fxgl-main" aria-hidden="true">${l}</span>
    ${Array.from({ length: SLICES }, () => `<span class="fxgl-slice" aria-hidden="true">${l}</span>`).join('')}
    ${Array.from({ length: BARS }, () => '<i class="fxgl-bar" aria-hidden="true"></i>').join('')}
  </${tag}>`;
  stage.append(style, wrap);
  const word = wrap.querySelector('.fxgl-word');
  return { style, wrap, word, c1: word.querySelector('.fxgl-c1'), c2: word.querySelector('.fxgl-c2'),
    slices: [...word.querySelectorAll('.fxgl-slice')], bars: [...word.querySelectorAll('.fxgl-bar')] };
}

const rnd = (a, b) => a + Math.random() * (b - a);

/* one glitch frame: random bands of the word jump sideways, the colour copies split, bars flash */
function glitchFrame(ui) {
  const clean = Math.random() < CLEAN_CHANCE;
  ui.slices.forEach((s) => {
    const on = !clean && Math.random() < 0.75;
    s.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    const top = rnd(0, 88); const h = rnd(4, 22);
    s.style.clipPath = `inset(${top}% -30% ${Math.max(0, 100 - top - h)}% -30%)`;
    s.firstElementChild.style.transform = `translateX(${rnd(-MAX_SHIFT, MAX_SHIFT).toFixed(3)}em)`;
  });
  const k = clean ? 0 : 1;
  ui.c1.style.transform = `translate(${(-rnd(0.02, RGB_SHIFT) * k).toFixed(3)}em, ${(rnd(-0.02, 0.02) * k).toFixed(3)}em)`;
  ui.c2.style.transform = `translate(${(rnd(0.02, RGB_SHIFT) * k).toFixed(3)}em, ${(rnd(-0.02, 0.02) * k).toFixed(3)}em)`;
  ui.bars.forEach((b) => {
    const on = !clean && Math.random() < 0.55;
    b.style.visibility = on ? 'visible' : 'hidden';
    if (on) Object.assign(b.style, { left: `${rnd(-5, 85)}%`, top: `${rnd(5, 105)}%`, width: `${rnd(0.4, 1.3)}em` });
  });
}

function rest(ui, split) {
  ui.slices.forEach((s) => { s.style.visibility = 'hidden'; });
  ui.bars.forEach((b) => { b.style.visibility = 'hidden'; });
  ui.c1.style.transform = `translate(${-split}em, 0)`;
  ui.c2.style.transform = `translate(${split}em, 0)`;
}

export function mount(stage, ctx) {
  const ui = build(stage, ctx);
  const paint = (c) => ui.wrap.style.setProperty('--gl-b', complement(c, ctx.mix, ctx.contrast));
  paint(ctx.colors);
  let speed = ctx.speed; let raf = 0; let t0 = 0; let lastStep = -1; let bursts = 0; let frames = 0;
  let pausedAt = 0;
  const restSplit = ctx.reduced ? REST_SPLIT : 0;
  rest(ui, restSplit);

  const stop = () => { cancelAnimationFrame(raf); raf = 0; rest(ui, restSplit); };
  const tick = (now) => {
    const t = (now - t0) * speed;
    if (t >= BURST) { stop(); return; }
    const step = Math.floor(t / STEP);
    if (step !== lastStep) { lastStep = step; glitchFrame(ui); frames++; ctx.frames.count++; }
    raf = requestAnimationFrame(tick);
  };
  const burst = () => {
    if (ctx.reduced) { rest(ui, restSplit); return; }
    bursts++;
    cancelAnimationFrame(raf); lastStep = -1; t0 = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const onVis = () => {
    if (document.hidden && raf) { pausedAt = performance.now(); cancelAnimationFrame(raf); raf = -1; }
    else if (!document.hidden && raf === -1) { t0 += performance.now() - pausedAt; raf = requestAnimationFrame(tick); }
  };

  const onEnter = (e) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') burst(); };
  const onClick = () => burst();
  ui.word.addEventListener('pointerenter', onEnter);
  ui.word.addEventListener('click', onClick);
  document.addEventListener('visibilitychange', onVis);

  burst();
  let miniTimer = 0;
  if (ctx.mini && !ctx.reduced) miniTimer = setInterval(() => { if (bursts >= MINI_BURSTS) clearInterval(miniTimer); else burst(); }, MINI_REPEAT);

  return {
    replay: burst,
    setSpeed: (s) => { const now = performance.now(); if (raf > 0) t0 = now - ((now - t0) * speed) / s; speed = s; },
    setColors: (c) => paint(c),
    state: () => ({ running: raf !== 0, bursts, glitchFrames: frames, word: WORD,
      split: ui.c1.style.transform, slicesVisible: ui.slices.filter((s) => s.style.visibility === 'visible').length }),
    destroy: () => {
      cancelAnimationFrame(raf); raf = 0; clearInterval(miniTimer);
      ui.word.removeEventListener('pointerenter', onEnter);
      ui.word.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVis);
      ui.wrap.remove(); ui.style.remove();
    },
  };
}
