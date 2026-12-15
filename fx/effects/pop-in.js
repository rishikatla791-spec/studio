/* fx/effects/pop-in.js: little shapes pop in one after another (scale 0 to 1.15 to 1 with a back ease and a
 * slight turn), then the headline's words pop in (reel 1, #2: "For new messages").
 * "Send a message" adds a chat bubble that pops in at the bottom while the older ones slide up. */

const SHAPE_DUR = 0.55;        /* s per shape */
const SHAPE_GAP = 0.13;        /* s between shapes */
const OVERSHOOT = 1.15;        /* the peak scale before settling at 1 */
const WORD_DUR = 0.6;
const WORD_GAP = 0.11;
const BUBBLE_DUR = 0.5;
const SLIDE_DUR = 0.45;        /* s older bubbles take to move up */
const MAX_BUBBLES = 8;
const TITLE = 'Your favorite messages';

const START = [
  { me: false, text: 'Are we still on for Friday?' },
  { me: true, text: 'Yes! 7pm works' },
];
const MORE = [
  { me: false, text: 'Perfect, I\'ll book a table' },
  { me: true, text: 'Love that place' },
  { me: false, text: 'Bring the photos from the trip?' },
  { me: true, text: 'Already in my bag' },
  { me: false, text: 'See you soon' },
  { me: true, text: 'On my way now' },
];

const SVG = {
  coin: `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="var(--pi-coin)"/><circle cx="50" cy="50" r="31" fill="none" stroke="var(--pi-coin-edge)" stroke-width="6"/>
    <path d="M28 34 A28 28 0 0 1 46 22" fill="none" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="7" stroke-linecap="round"/></svg>`,
  heart: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 88 C20 66 6 50 8 32 C10 16 24 8 36 10 C44 11 48 17 50 22 C52 17 56 11 64 10 C76 8 90 16 92 32 C94 50 80 66 50 88Z" fill="var(--fx-accent)"/>
    <path d="M24 30 C26 22 32 19 37 19" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="6" stroke-linecap="round"/></svg>`,
  sparkle: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4 C54 34 66 46 96 50 C66 54 54 66 50 96 C46 66 34 54 4 50 C34 46 46 34 50 4Z" fill="var(--pi-b)"/></svg>`,
};

const css = `
.fxpi-wrap { position: absolute; inset: 0; display: grid; grid-template-columns: 1.15fr 1fr; gap: 4cqw; padding: 6cqmin; align-items: center;
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif; color: var(--fx-ink); }
.fxpi-hero { display: grid; gap: 3cqmin; justify-items: start; }
.fxpi-shapes { display: flex; gap: 1.6cqmin; }
.fxpi-shape { width: min(10cqw, 17cqh); aspect-ratio: 1; }
.fxpi-shape svg { width: 100%; height: 100%; display: block; overflow: visible; }
.fxpi-title { margin: 0; font: 700 min(7.4cqw, 13cqh)/1.02 'Bricolage Grotesque', system-ui, sans-serif; letter-spacing: -.03em; }
.fxpi-w { display: inline-block; margin-right: .22em; transform-origin: 50% 80%; }
.fxpi-chat { height: 100%; max-height: 86cqh; display: grid; grid-template-rows: minmax(0, 1fr) auto; gap: 2cqmin; padding: 2.4cqmin; border-radius: 22px;
  background: var(--pi-surface); border: 1px solid var(--fx-line); }
.fxpi-thread { display: flex; flex-direction: column; justify-content: flex-end; gap: .5em; overflow: hidden; font-size: clamp(12px, 1cqw + 7px, 16px); }
.fxpi-b { max-width: 80%; padding: .55em .95em; border-radius: 1.1em 1.1em 1.1em .3em; background: var(--pi-them); color: var(--fx-ink); align-self: flex-start; transform-origin: 0 100%; line-height: 1.35; }
.fxpi-b.is-me { align-self: flex-end; border-radius: 1.1em 1.1em .3em 1.1em; background: var(--fx-accent); color: var(--fx-on-accent); transform-origin: 100% 100%; }
.fxpi-send { all: unset; box-sizing: border-box; min-height: 44px; padding: 0 1.2em; border-radius: 999px; background: var(--fx-ink); color: var(--fx-bg); cursor: pointer;
  font: 600 clamp(12px, .9cqw + 7px, 15px)/1 'Plus Jakarta Sans', system-ui, sans-serif; display: inline-flex; align-items: center; justify-content: center; gap: .5em;
  transition: transform calc(150ms / var(--fx-speed, 1)) ease-out; }
.fxpi-send:hover { transform: translateY(-1px); }
.fxpi-send:active { transform: scale(.97); }
@container (max-aspect-ratio: 1/1) {
  .fxpi-wrap { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); align-items: stretch; gap: 4cqmin; padding: 6cqmin 5cqmin; }
  .fxpi-shape { width: min(13cqw, 9cqh); }
  .fxpi-title { font-size: min(10cqw, 8cqh); }
  .fxpi-chat { max-height: none; }
}
.fx-mini .fxpi-wrap { grid-template-columns: 1fr; justify-items: center; }
.fx-mini .fxpi-hero { justify-items: center; text-align: center; }
.fx-mini .fxpi-shape { width: 17cqh; }
.fx-mini .fxpi-title { font-size: 15cqh; }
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
function paintVars(el, c, mix, contrast) {
  let b = rotateHue(c.accent, 160);
  for (let t = 0.15; contrast(b, c.bg) < 2.2 && t < 1; t += 0.15) b = mix(rotateHue(c.accent, 160), c.ink, t);
  const coin = rotateHue(c.accent, 30);
  el.style.setProperty('--pi-b', b);
  el.style.setProperty('--pi-coin', coin);
  el.style.setProperty('--pi-coin-edge', mix(coin, '#000000', 0.18));
  el.style.setProperty('--pi-surface', c.dark ? mix(c.bg, '#FFFFFF', 0.05) : mix(c.bg, '#FFFFFF', 0.6));
  el.style.setProperty('--pi-them', c.dark ? mix(c.bg, '#FFFFFF', 0.13) : mix(c.bg, c.ink, 0.08));
}

function build(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxpi-wrap';
  const chat = ctx.mini ? '' : `<section class="fxpi-chat" aria-label="Messages (sample)">
      <div class="fxpi-thread" role="log" aria-live="polite"></div>
      <button type="button" class="fxpi-send">Send a message</button></section>`;
  wrap.innerHTML = `<div class="fxpi-hero">
      <div class="fxpi-shapes" aria-hidden="true">${['coin', 'heart', 'sparkle'].map((k) => `<span class="fxpi-shape">${SVG[k]}</span>`).join('')}</div>
      <h2 class="fxpi-title">${TITLE.split(' ').map((w) => `<span class="fxpi-w">${w}</span>`).join(' ')}</h2>
    </div>${chat}`;
  if (ctx.mini) stage.classList.add('fx-mini');
  stage.append(style, wrap);
  return { style, wrap, shapes: [...wrap.querySelectorAll('.fxpi-shape')], words: [...wrap.querySelectorAll('.fxpi-w')],
    thread: wrap.querySelector('.fxpi-thread'), send: wrap.querySelector('.fxpi-send') };
}

const bubble = (m) => { const el = document.createElement('div'); el.className = `fxpi-b${m.me ? ' is-me' : ''}`; el.textContent = m.text; return el; };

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

/* scale 0 -> 1.15 -> 1 with a slight turn: an overshoot keyframe, then a back-eased settle */
function popTo(tl, targets, at, dur, gap) {
  tl.fromTo(targets, { scale: 0, rotation: (i) => (i % 2 ? 14 : -14), opacity: 0 },
    { keyframes: [{ scale: OVERSHOOT, rotation: 0, opacity: 1, duration: dur * 0.6, ease: 'back.out(1.6)' }, { scale: 1, duration: dur * 0.4, ease: 'power2.inOut' }], stagger: gap }, at);
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const ui = build(stage, ctx);
  paintVars(ui.wrap, ctx.colors, ctx.mix, ctx.contrast);
  const clock = makeClock(gsap, ctx.frames, ctx.speed);
  let done = false; let sent = 0; let next = 0;

  const resetThread = () => { if (ui.thread) ui.thread.replaceChildren(...START.map(bubble)); sent = 0; next = 0; };

  const play = () => {
    clock.kill(); done = false; resetThread();
    const all = [...ui.shapes, ...ui.words, ...(ui.thread ? ui.thread.children : [])];
    gsap.set(all, { clearProps: 'transform,opacity,color' });
    if (ctx.reduced) { done = true; return; }
    const tl = gsap.timeline({ onComplete: () => { done = true; gsap.set(ui.words, { clearProps: 'color' }); } });
    popTo(tl, ui.shapes, 0, SHAPE_DUR, SHAPE_GAP);
    const wordsAt = SHAPE_GAP * ui.shapes.length + 0.15;
    tl.fromTo(ui.words, { scale: 0.5, yPercent: 35, opacity: 0 }, { scale: 1, yPercent: 0, opacity: 1, duration: WORD_DUR, ease: 'back.out(1.7)', stagger: WORD_GAP }, wordsAt);
    tl.fromTo(ui.words, { color: ctx.colors.muted }, { color: ctx.colors.ink, duration: WORD_DUR * 1.4, ease: 'power2.out', stagger: WORD_GAP }, wordsAt);
    if (ui.thread) popTo(tl, [...ui.thread.children], wordsAt + 0.3, BUBBLE_DUR, 0.18);
    clock.add(tl);
  };

  /* FLIP: measure the old bubbles, add the new one, then slide the old ones up from where they were */
  const sendMessage = () => {
    const m = MORE[next % MORE.length]; next++; sent++;
    const el = bubble(m);
    while (ui.thread.children.length >= MAX_BUBBLES) ui.thread.firstElementChild.remove();
    const olds = [...ui.thread.children];
    const before = olds.map((o) => o.getBoundingClientRect().top);
    ui.thread.append(el);
    if (ctx.reduced) return;
    olds.forEach((o, i) => {
      const dy = before[i] - o.getBoundingClientRect().top;          /* both rects include any slide still running */
      if (dy) clock.add(gsap.fromTo(o, { y: Number(gsap.getProperty(o, 'y')) + dy }, { y: 0, duration: SLIDE_DUR, ease: 'power3.out', overwrite: 'auto' }));
    });
    const tl = gsap.timeline(); popTo(tl, el, 0, BUBBLE_DUR, 0); clock.add(tl);
  };
  if (ui.send) ui.send.addEventListener('click', sendMessage);

  play();

  return {
    replay: play,
    setSpeed: (s) => clock.setSpeed(s),
    setColors: (c) => paintVars(ui.wrap, c, ctx.mix, ctx.contrast),
    state: () => ({ done, running: clock.running(), sent, bubbles: ui.thread ? ui.thread.children.length : 0,
      shapes: ui.shapes.map((s) => Number(gsap.getProperty(s, 'scale')).toFixed(2)), words: ui.words.length }),
    destroy: () => {
      clock.kill();
      if (ui.send) ui.send.removeEventListener('click', sendMessage);
      ui.wrap.remove(); ui.style.remove(); stage.classList.remove('fx-mini');
    },
  };
}
