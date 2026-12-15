/* fx/effects/parallax.js: a layered dusk landscape that fakes 3D depth (reel 1, #9 "Fakes 3D depth", the Firewatch poster).
 * Nine flat SVG layers (sky, sun, far peaks, ridge, title, hills, forest, near pines, a cliff with a small standing figure),
 * every one a tone on a ramp from a light accent tint to a deep ground, so it works on any palette.
 * Scrolling the inner scroller (ScrollTrigger, scroller set) lifts the layers into place at different speeds while the sun
 * sinks; the title rises from behind the ridge. A fine pointer shifts the layers by depth. One rAF loop lerps both and stops
 * when settled. */

const VB_W = 1600;                 /* scene units; the viewBox is fitted to the stage's aspect */
const VB_H = 900;
const MIN_W = 760;                 /* narrowest slice of the scene we show (portrait), extra room goes to the sky */
const MAX_W = 2100;
const FOCUS_X = 660;               /* in portrait keep the cliff and the sun in frame */
const X0 = -340; const X1 = 1940; const FLOOR = 1700;
const SCROLL_SHIFT = 230;          /* how far the nearest layer travels over the whole scroll */
const TITLE_DROP = 540;            /* the title starts this far down, hidden behind the ridge */
const TITLE_Y = 280;               /* title baseline when it has risen */
const PTR_X = 36; const PTR_Y = 14;
const LERP = 6.5;                  /* per second, scaled by speed: the scrub's small lag */
const SETTLE = 0.0004;
const SCROLL_PAGES = 4;
const REPLAY_MS = 3200;
const REPLAY_DELAY = 0.25;
const MINI_PERIOD = 7000;
const HINT_FADE = 6;               /* the scroll hint is gone by progress 1/6 */

/* depth: how much the layer travels on scroll; pd: how much the pointer moves it */
const LAYERS = [
  { n: 'sky', d: 0, pd: 0.03 }, { n: 'sun', d: -0.3, pd: 0.08 }, { n: 'far', d: 0.18, pd: 0.16 },
  { n: 'title', d: 0, pd: 0.26 }, { n: 'ridge', d: 0.36, pd: 0.32 }, { n: 'mid', d: 0.52, pd: 0.46 },
  { n: 'forest', d: 0.7, pd: 0.62 }, { n: 'near', d: 0.86, pd: 0.8 }, { n: 'cliff', d: 1, pd: 1 },
];

let uid = 0;
const rng = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const f1 = (n) => n.toFixed(1);

const css = `
.fxpx-root { position: absolute; inset: 0; }
.fxpx-svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxpx-scroll { z-index: 2; }
.fxpx-space { height: ${SCROLL_PAGES * 100}%; }
.fxpx-title { font-family: "Bricolage Grotesque", system-ui, sans-serif; font-weight: 700; letter-spacing: .05em; fill: var(--fxpx-title); }
.fxpx-hint { position: absolute; left: 50%; bottom: 4.5cqh; z-index: 3; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 1.2cqh;
  pointer-events: none; color: var(--fxpx-hint); font: 500 clamp(10px, 1.3cqw, 13px)/1 "Geist Mono", ui-monospace, monospace; letter-spacing: .16em; text-transform: uppercase; text-shadow: 0 1px 6px rgb(0 0 0 / .35); }
.fxpx-hint i { width: 1px; height: 5cqh; background: currentColor; opacity: .7; }
.fx-mini .fxpx-hint { display: none; }
`;

/* ------------------------------------------------------------------ scene geometry */
function ridge(seed, baseY, amp, step, sharp) {
  const r = rng(seed); const ph = [r() * 6, r() * 6, r() * 6];
  const at = (x) => {
    const s = Math.sin(x / 270 + ph[0]) * 0.55 + Math.sin(x / 117 + ph[1]) * 0.3 + Math.sin(x / 49 + ph[2]) * 0.15;
    return baseY - (sharp ? 1 - Math.abs(s) : (s + 1) / 2) * amp;
  };
  const pts = [];
  for (let x = X0; x < X1; x += step * (0.7 + r() * 0.6)) pts.push(`${f1(x)},${f1(at(x))}`);
  pts.push(`${X1},${f1(at(X1))}`);
  return { d: `M${X0},${FLOOR} L${pts.join(' L')} L${X1},${FLOOR} Z`, at };
}

const PINE = [[0, -1], [-0.22, -0.7], [-0.11, -0.7], [-0.36, -0.42], [-0.19, -0.42], [-0.5, -0.1], [-0.06, -0.1], [-0.06, 0.05],
  [0.06, 0.05], [0.06, -0.1], [0.5, -0.1], [0.19, -0.42], [0.36, -0.42], [0.11, -0.7], [0.22, -0.7]];
const pine = (x, b, h) => `M${PINE.map(([u, v]) => `${f1(x + u * h * 0.42)},${f1(b + v * h)}`).join('L')}Z`;

function trees(seed, at, minH, maxH, gap, from = X0, to = X1) {
  const r = rng(seed); let d = '';
  for (let x = from; x <= to; x += gap * (0.5 + r())) { const h = minH + r() * (maxH - minH); d += pine(x, at(x) + h * 0.12, h); }
  return d;
}

const CLIFF = 'M-340,1700 L-340,378 L60,384 L200,390 L330,396 L440,403 L484,409 L492,432 L462,470 L478,522 L444,566 L468,622 L430,682 L454,744 L414,806 L442,872 L404,942 L420,1700 Z';
const FIGURE = 'M441,404 L443.5,385 L448.5,385 L451.5,404 L448.6,404 L446,391 L443.8,404 Z M440,387 L441,369 Q446,364.5 451,369 L452,387 Z M435.5,369.5 L441.5,369 L441.5,384 L435,384 Z M454,404 L456.5,371 L457.8,371 L455.4,404 Z';

function layerMarkup(id) {
  const far = ridge(11, 520, 175, 56, true);
  const rid = ridge(23, 604, 92, 40, true);
  const mid = ridge(37, 676, 64, 34, false);
  const fst = ridge(41, 770, 58, 30, false);
  const near = ridge(53, 868, 84, 40, false);
  const sky = `<rect x="${X0}" y="-1400" width="${X1 - X0}" height="${FLOOR + 1400}" fill="url(#${id}-sky)"/>`
    + [[180, 150, 520], [760, 196, 640], [1220, 232, 420], [90, 300, 360], [980, 330, 560]].map(([x, y, w], i) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${10 + (i % 3) * 5}" rx="8" style="fill:var(--fxpx-band)" opacity=".55"/>`).join('');
  const sun = `<circle cx="900" cy="470" r="330" fill="url(#${id}-glow)"/><circle cx="900" cy="470" r="118" style="fill:var(--fxpx-sun)"/>`;
  const cliff = `<path d="${CLIFF}"/><path d="${pine(118, 390, 120) + pine(170, 392, 168) + pine(236, 395, 104)}"/><path d="${FIGURE}"/><circle cx="446" cy="360" r="5.6"/>`;
  return {
    sky, sun,
    far: `<path d="${far.d}"/>`,
    ridge: `<path d="${rid.d}"/>`,
    mid: `<path d="${mid.d}"/><path d="${trees(5, mid.at, 20, 42, 11)}"/>`,
    forest: `<path d="${fst.d}"/><path d="${trees(7, fst.at, 46, 98, 15)}"/>`,
    near: `<path d="${near.d}"/><path d="${trees(9, near.at, 96, 214, 30, 520)}"/>`,
    cliff,
    title: `<text class="fxpx-title" x="800" y="${TITLE_Y}" text-anchor="middle" font-size="150">LOOKOUT</text>`,
  };
}

function svgMarkup(id) {
  const m = layerMarkup(id);
  const groups = LAYERS.map((l) => `<g data-l="${l.n}" style="fill:var(--fxpx-${l.n})">${m[l.n]}</g>`).join('');
  return `<svg class="fxpx-svg" viewBox="0 0 ${VB_W} ${VB_H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-sky" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="600">
        <stop offset="0" style="stop-color:var(--fxpx-sky0)"/><stop offset="1" style="stop-color:var(--fxpx-sky1)"/></linearGradient>
      <radialGradient id="${id}-glow"><stop offset=".3" style="stop-color:var(--fxpx-glow)" stop-opacity=".9"/>
        <stop offset=".55" style="stop-color:var(--fxpx-glow)" stop-opacity=".32"/><stop offset="1" style="stop-color:var(--fxpx-glow)" stop-opacity="0"/></radialGradient>
    </defs>${groups}</svg>`;
}

/* ------------------------------------------------------------------ colour: one ramp from a light accent tint to the deep ground */
function paintVars(el, c, mix) {
  const L = c.dark ? mix(c.accent, '#FFFFFF', 0.62) : mix(c.bg, c.accent, 0.2);
  const D = c.dark ? mix(c.bg, '#000000', 0.2) : mix(c.ink, c.accent, 0.1);
  const ramp = (t) => (t < 0.35 ? mix(L, c.accent, t / 0.35) : mix(c.accent, D, (t - 0.35) / 0.65));
  const v = {
    sky0: ramp(0.33), sky1: ramp(0.1), band: ramp(0.03), sun: mix(L, '#FFFFFF', 0.72), glow: mix(L, '#FFFFFF', 0.3),
    sky: ramp(0.2), far: ramp(0.21), ridge: ramp(0.38), mid: ramp(0.53), forest: ramp(0.69), near: ramp(0.84), cliff: ramp(1),
    title: ramp(0.64), hint: mix(L, "#FFFFFF", 0.6),
  };
  Object.entries(v).forEach(([k, val]) => el.style.setProperty(`--fxpx-${k}`, val));
}

/* fit the viewBox to the stage so portrait shows more sky instead of cropping the cliff */
function fitBox(w, h) {
  const a = w / Math.max(1, h);
  const W = clamp(VB_H * a, MIN_W, MAX_W);
  const H = W / a;
  const cx = FOCUS_X + (VB_W / 2 - FOCUS_X) * clamp((W - MIN_W) / (VB_W - MIN_W), 0, 1);
  return { x: cx - W / 2, y: VB_H - H, w: W, h: H };
}

function build(stage, ctx, id) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxpx-root';
  root.innerHTML = svgMarkup(id)
    + (ctx.mini ? '' : '<div class="fxpx-hint" aria-hidden="true"><span>Scroll</span><i></i></div>')
    + (ctx.mini ? '' : `<div class="fx-scroller fxpx-scroll" tabindex="0" aria-label="Landscape scene. Scroll to move through the layers"><div class="fxpx-space"></div></div>`);
  if (ctx.mini) stage.classList.add('fx-mini');
  stage.append(style, root);
  paintVars(root, ctx.colors, ctx.mix);
  const groups = Object.fromEntries([...root.querySelectorAll('[data-l]')].map((g) => [g.dataset.l, g]));
  return { style, root, svg: root.querySelector('svg'), groups, title: root.querySelector('.fxpx-title'), hint: root.querySelector('.fxpx-hint'), scroller: root.querySelector('.fxpx-scroll') };
}

/* ------------------------------------------------------------------ the rig: state + helpers shared by mount's parts */
function applyLayers(R) {
  const { S, el } = R;
  LAYERS.forEach((l) => {
    const y = l.n === 'title' ? (1 - S.p) * TITLE_DROP : (1 - S.p) * SCROLL_SHIFT * l.d;
    const x = -S.px * PTR_X * l.pd; const yy = y - S.py * PTR_Y * l.pd;
    S.offsets[l.n] = Math.round(yy * 10) / 10;
    el.groups[l.n].setAttribute('transform', `translate(${f1(x)} ${f1(yy)})`);
  });
  if (el.hint) el.hint.style.opacity = String(clamp(1 - S.p * HINT_FADE, 0, 1));
}

/* rise, hold, sink: a cheap self-playing loop for the card */
function miniTarget(S, now) {
  const ph = (((now - S.t0) * S.speed) % MINI_PERIOD) / MINI_PERIOD;
  return clamp(0.5 - 0.5 * Math.cos(ph * Math.PI * 2) * 1.25, 0, 1);
}

/* one rAF loop lerps scroll progress and pointer toward their targets, then stops when settled */
function makeLoop(R) {
  const { S, ctx } = R;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - S.last) / 1000); S.last = now;
    if (ctx.mini) S.pT = miniTarget(S, now);
    const k = 1 - Math.exp(-dt * LERP * S.speed);
    S.p += (S.pT - S.p) * k; S.px += (S.pxT - S.px) * k; S.py += (S.pyT - S.py) * k;
    ctx.frames.count++;
    const settled = !ctx.mini && Math.abs(S.pT - S.p) < SETTLE && Math.abs(S.pxT - S.px) < SETTLE && Math.abs(S.pyT - S.py) < SETTLE;
    if (settled) { S.p = S.pT; S.px = S.pxT; S.py = S.pyT; }
    applyLayers(R);
    S.raf = settled ? 0 : requestAnimationFrame(tick);
  };
  R.wake = () => {
    if (S.raf || ctx.reduced || document.hidden) return;
    S.last = performance.now(); S.raf = requestAnimationFrame(tick);
  };
  R.sleep = () => { cancelAnimationFrame(S.raf); S.raf = 0; };
}

/* fit the viewBox and the title to the stage on every resize */
function wireResize(R) {
  const { stage, el } = R;
  const fit = () => {
    const r = stage.getBoundingClientRect(); const b = fitBox(r.width, r.height);
    el.svg.setAttribute('viewBox', `${f1(b.x)} ${f1(b.y)} ${f1(b.w)} ${f1(b.h)}`);
    el.title.setAttribute('x', f1(b.x + b.w * 0.56));
    el.title.setAttribute('font-size', f1(Math.min(150, b.w * 0.12)));
    if (R.st) R.st.refresh();
  };
  const ro = new ResizeObserver(fit); ro.observe(stage); fit();
  return () => ro.disconnect();
}

/* a fine pointer shifts the layers by depth */
function wirePointer(R) {
  const { stage, S } = R;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return () => {};
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = stage.getBoundingClientRect();
    S.pxT = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
    S.pyT = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
    R.wake();
  };
  const onLeave = () => { S.pxT = 0; S.pyT = 0; R.wake(); };
  stage.addEventListener('pointermove', onMove); stage.addEventListener('pointerleave', onLeave);
  return () => { stage.removeEventListener('pointermove', onMove); stage.removeEventListener('pointerleave', onLeave); };
}

/* ScrollTrigger on the inner scroller sets the target; a user scroll cancels Replay's auto-scroll */
function wireScroll(R, ScrollTrigger) {
  const { el, S } = R;
  if (ScrollTrigger) R.st = ScrollTrigger.create({ scroller: el.scroller, start: 0, end: 'max', onUpdate: (self) => { S.pT = self.progress; R.wake(); } });
  const userScroll = () => stopAuto(R);
  const types = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  if (el.scroller) types.forEach((t) => el.scroller.addEventListener(t, userScroll, { passive: true }));
  const onVis = () => (document.hidden ? R.sleep() : R.wake());
  document.addEventListener('visibilitychange', onVis);
  return () => {
    if (R.st) R.st.kill();
    if (el.scroller) types.forEach((t) => el.scroller.removeEventListener(t, userScroll));
    document.removeEventListener('visibilitychange', onVis);
  };
}

function stopAuto(R) { if (R.auto) { R.auto.kill(); R.auto = null; } }

/* Replay: back to the top, then scroll the inner scroller through to the end */
function replay(R) {
  const { S, ctx, el } = R;
  stopAuto(R);
  if (ctx.reduced) { S.p = S.pT = 1; applyLayers(R); return; }
  if (ctx.mini) { S.t0 = performance.now(); S.p = 0; R.wake(); return; }
  el.scroller.scrollTop = 0; S.p = S.pT = 0; applyLayers(R);
  if (R.st) R.st.update();
  const max = el.scroller.scrollHeight - el.scroller.clientHeight;
  R.auto = R.gsap.to(el.scroller, { scrollTop: max, duration: REPLAY_MS / 1000, delay: REPLAY_DELAY, ease: 'power2.inOut', onComplete: () => { R.auto = null; } });
  R.auto.timeScale(S.speed);
}

const readState = ({ S }) => ({
  progress: Math.round(S.p * 1000) / 1000, target: Math.round(S.pT * 1000) / 1000, done: S.p > 0.999,
  running: S.raf !== 0, offsets: { ...S.offsets }, titleVisible: S.p > 0.85, pointer: [Math.round(S.px * 100) / 100, Math.round(S.py * 100) / 100],
});

/* ------------------------------------------------------------------ mount */
export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const interactive = !ctx.mini && !ctx.reduced;
  const ScrollTrigger = interactive ? await ctx.need('ScrollTrigger') : null;
  const done = ctx.reduced ? 1 : 0;
  const S = { p: done, pT: done, px: 0, py: 0, pxT: 0, pyT: 0, raf: 0, last: 0, t0: performance.now(), speed: ctx.speed, offsets: {} };
  const R = { stage, ctx, gsap, S, el: build(stage, ctx, `fxpx${++uid}`), st: null, auto: null };
  makeLoop(R);
  const cleanups = [wireResize(R), interactive ? wirePointer(R) : () => {}, wireScroll(R, ScrollTrigger)];
  applyLayers(R);
  if (ctx.mini) R.wake();
  return {
    replay: () => replay(R),
    setSpeed: (s) => { S.speed = s; if (R.auto) R.auto.timeScale(s); },
    setColors: (c) => paintVars(R.el.root, c, ctx.mix),
    state: () => readState(R),
    destroy: () => {
      R.sleep(); stopAuto(R); cleanups.forEach((fn) => fn());
      R.el.root.remove(); R.el.style.remove(); stage.classList.remove('fx-mini');
    },
  };
}
