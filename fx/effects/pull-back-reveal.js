/* fx/effects/pull-back-reveal.js: opens extremely close on a glowing sun, then scrolling pulls the camera back to show it
 * sitting in a reflecting pool inside a desert temple (reel 2, #10, casadisolare.com).
 * One SVG scene group is scaled from 7 to 1 around the sphere while the sphere drifts from the bottom of the frame to its
 * place in the pool; a haze in the ground colour lifts to reveal the dunes, the arch, the columns and the ceiling ring.
 * A big italic title fades and slides in at the end. Driven by ScrollTrigger on the inner scroller, smoothed by a small
 * lerp (the scrub lag) in one rAF loop that stops when settled. */

const VB_W = 1600; const VB_H = 900;
const MIN_W = 1000;                /* narrowest slice of the scene (portrait); extra height goes above and below */
const MAX_W = 2200;
const SUN = { x: 800, y: 584, r: 100 };
const S0 = 7;                      /* opening zoom */
const GLOW_R = 2.7;                /* halo radius in sphere radii */
const START_Y = 0.97;              /* where the sphere's centre sits in the frame at the opening zoom */
const HAZE_END = 0.55;             /* the ground-coloured haze is gone by this progress */
const TITLE_FROM = 0.74; const BODY_FROM = 0.84;
const HINT_FADE = 8;
const LERP = 6;                    /* per second, scaled by speed: the scrub's small lag */
const SETTLE = 0.0004;
const SCROLL_PAGES = 4;
const REPLAY_MS = 4200;
const REPLAY_DELAY = 0.3;
const MINI_PERIOD = 8000;

let uid = 0;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const f1 = (n) => n.toFixed(1);
const smooth = (t) => t * t * (3 - 2 * t);
const outCubic = (t) => 1 - (1 - t) ** 3;

const css = `
.fxpb-root { position: absolute; inset: 0; }
.fxpb-svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxpb-scroll { z-index: 3; }
.fxpb-space { height: ${SCROLL_PAGES * 100}%; }
.fxpb-title { position: absolute; left: 0; right: 0; top: 17%; z-index: 2; margin: 0; text-align: center; pointer-events: none;
  font: italic 400 min(21cqw, 36cqh)/.9 "Bodoni 72", Didot, "Playfair Display", Georgia, "Times New Roman", serif; letter-spacing: -.035em;
  color: var(--fxpb-title); text-shadow: 0 .02em .12em var(--fxpb-title-shadow); opacity: 0; }
.fxpb-title small { font: 500 clamp(10px, 1.3cqw, 14px)/1 "Geist Mono", ui-monospace, monospace; font-style: normal; letter-spacing: .08em; vertical-align: super; margin-left: .4em; text-shadow: none; }
.fxpb-body { position: absolute; left: 3cqw; bottom: 4cqh; z-index: 2; max-width: 22ch; margin: 0; pointer-events: none; opacity: 0;
  font: 500 clamp(10px, 1.35cqw, 14px)/1.4 "Plus Jakarta Sans", system-ui, sans-serif; color: var(--fxpb-body); }
.fxpb-hint { position: absolute; left: 50%; bottom: 5cqh; z-index: 2; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 1.4cqh;
  pointer-events: none; color: var(--fxpb-hint); font: 500 clamp(10px, 1.3cqw, 13px)/1 "Geist Mono", ui-monospace, monospace; letter-spacing: .14em; text-transform: uppercase; }
.fxpb-hint i { width: 22px; height: 22px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px currentColor; display: grid; place-items: center; }
.fxpb-hint i::after { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.fx-mini .fxpb-hint, .fx-mini .fxpb-body, .fx-mini .fxpb-title small { display: none; }
.fx-mini .fxpb-title { font-size: 22cqw; }
@container (max-aspect-ratio: 1/1) { .fxpb-body { display: none; } }
`;

/* ------------------------------------------------------------------ the temple, drawn at scale 1 */
const MESAS_FAR = 'M-900,640 L-900,520 L-420,520 L-380,486 L-60,486 L-20,540 L260,540 L300,512 L520,512 L548,556 L700,556 L720,530 L900,530 L930,560 L1120,560 L1150,500 L1420,500 L1460,536 L1760,536 L1800,494 L2500,494 L2500,640 Z';
const ROCK_L = 'M-900,640 L-900,300 L-640,292 L-610,320 L-380,312 L-330,346 L-120,338 L-80,372 L120,366 L170,410 L330,404 L370,452 L520,456 L560,520 L600,560 L600,640 Z';
const ROCK_R = 'M1000,640 L1040,548 L1080,470 L1240,462 L1270,420 L1440,426 L1480,380 L1700,388 L1740,340 L1980,346 L2020,306 L2500,300 L2500,640 Z';
const STRATA = [[-860, 360, 520], [-600, 420, 760], [-300, 480, 820], [1120, 500, 600], [1300, 444, 700], [1560, 400, 860], [1500, 560, 900]];
const ARCH = 'M612,700 L612,430 A188,188 0 0 1 988,430 L988,700 Z M684,700 L684,436 A116,116 0 0 1 916,436 L916,700 Z';
const CEIL = 'M-350,-60 A1150,262 0 0 0 1950,-60 L2600,-60 L2600,-2400 L-1000,-2400 L-1000,-60 Z M1620,-80 A820,232 0 0 0 -20,-80 A820,232 0 0 0 1620,-80 Z';

function column(x, w, id) {
  return `<rect x="${x - 14}" y="812" width="${w + 28}" height="30" rx="4" style="fill:var(--fxpb-stone-d)"/>`
    + `<rect x="${x}" y="80" width="${w}" height="740" fill="url(#${id}-col)"/>`
    + `<ellipse cx="${x + w / 2}" cy="842" rx="${w / 2 + 26}" ry="10" style="fill:var(--fxpb-stone-d)" opacity=".7"/>`;
}

function backdrop(id) {
  const strata = STRATA.map(([x, y, w]) => `<path d="M${x},${y} h${w}" />`).join('');
  return `<rect x="-3000" y="-3000" width="7600" height="6000" fill="url(#${id}-sky)"/>`
    + `<path d="${MESAS_FAR}" style="fill:var(--fxpb-mesa-far)"/>`
    + `<rect x="-3000" y="600" width="7600" height="3000" fill="url(#${id}-floor)"/>`
    + `<path d="${ROCK_L}" style="fill:var(--fxpb-mesa)"/><path d="${ROCK_R}" style="fill:var(--fxpb-mesa)"/>`
    + `<g style="stroke:var(--fxpb-mesa-line)" stroke-width="5" stroke-linecap="round" opacity=".55">${strata}</g>`;
}

function temple(id) {
  return `<ellipse cx="800" cy="800" rx="1000" ry="262" style="fill:var(--fxpb-stone-d)"/>`
    + `<ellipse cx="800" cy="776" rx="1000" ry="256" style="fill:var(--fxpb-stone)"/>`
    + `<path d="${ARCH}" fill-rule="evenodd" fill="url(#${id}-arch)"/>`
    + `<ellipse cx="800" cy="716" rx="350" ry="80" style="fill:var(--fxpb-stone-l)"/>`
    + `<ellipse cx="800" cy="722" rx="318" ry="64" fill="url(#${id}-water)"/>`
    + `<g clip-path="url(#${id}-pool)"><ellipse cx="800" cy="744" rx="80" ry="26" fill="url(#${id}-sun)" opacity=".5"/>`
    + `<ellipse cx="800" cy="700" rx="240" ry="8" style="fill:var(--fxpb-sky1)" opacity=".35"/></g>`
    + column(356, 96, id) + column(1148, 96, id)
    + `<path d="${CEIL}" fill-rule="evenodd" style="fill:var(--fxpb-stone-s)"/>`
    + `<path d="M-350,-60 A1150,262 0 0 0 1950,-60" fill="none" style="stroke:var(--fxpb-stone-l)" stroke-width="6" opacity=".7"/>`;
}

function sphere(id) {
  const { x, y, r } = SUN;
  return `<rect class="fxpb-haze" x="-3000" y="-3000" width="7600" height="6000" style="fill:var(--fxpb-sky0)"/>`
    + `<circle cx="${x}" cy="${y}" r="${r * GLOW_R}" fill="url(#${id}-glow)"/>`
    + `<rect x="${x - 34}" y="${y + r - 10}" width="68" height="40" style="fill:var(--fxpb-stone-d)"/>`
    + `<ellipse cx="${x}" cy="${y + r + 30}" rx="34" ry="7" style="fill:var(--fxpb-stone-s)"/>`
    + `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}-sun)"/>`;
}

function defs(id) {
  const st = (o, v, a = 1) => `<stop offset="${o}" style="stop-color:var(--fxpb-${v})" stop-opacity="${a}"/>`;
  return `<defs>
    <linearGradient id="${id}-sky" gradientUnits="userSpaceOnUse" x1="0" y1="-120" x2="0" y2="600">${st(0, 'sky0')}${st(1, 'sky1')}</linearGradient>
    <linearGradient id="${id}-floor" gradientUnits="userSpaceOnUse" x1="0" y1="560" x2="0" y2="1000">${st(0, 'floor0')}${st(1, 'floor1')}</linearGradient>
    <linearGradient id="${id}-col" x1="0" y1="0" x2="1" y2="0">${st(0, 'stone-s')}${st(0.32, 'stone-l')}${st(0.6, 'stone')}${st(1, 'stone-d')}</linearGradient>
    <linearGradient id="${id}-arch" x1="0" y1="0" x2="1" y2="0">${st(0, 'stone-l')}${st(0.45, 'stone')}${st(1, 'stone-s')}</linearGradient>
    <linearGradient id="${id}-water" x1="0" y1="0" x2="0" y2="1">${st(0, 'water0')}${st(1, 'water1')}</linearGradient>
    <radialGradient id="${id}-sun" cx=".5" cy=".5" r=".5" fx=".38" fy=".3">${st(0, 'sun0')}${st(0.55, 'sun1')}${st(1, 'sun2')}</radialGradient>
    <radialGradient id="${id}-glow">${st(0.25, 'glow', 0.75)}${st(0.5, 'glow', 0.26)}${st(1, 'glow', 0)}</radialGradient>
    <clipPath id="${id}-pool"><ellipse cx="800" cy="722" rx="318" ry="64"/></clipPath>
  </defs>`;
}

/* ------------------------------------------------------------------ colour */
function palette(c, mix, contrast) {
  const D = c.dark ? mix(c.bg, '#000000', 0.25) : mix(c.ink, c.accent, 0.15);
  const L = mix(c.accent, '#FFFFFF', 0.72);
  const sky0 = c.dark ? mix(c.bg, c.accent, 0.3) : mix(c.bg, c.accent, 0.4);
  const sky1 = c.dark ? mix(sky0, mix(c.accent, '#FFFFFF', 0.45), 0.72) : mix(c.bg, c.accent, 0.16);
  const stone = c.dark ? mix(L, c.bg, 0.3) : mix(c.bg, c.accent, 0.12);
  const v = {
    sky0, sky1, 'mesa-far': mix(sky1, c.accent, 0.3), mesa: mix(c.accent, D, 0.3), 'mesa-line': mix(c.accent, D, 0.6),
    floor0: mix(sky1, c.accent, 0.45), floor1: mix(c.accent, D, 0.25),
    stone, 'stone-l': mix(stone, '#FFFFFF', 0.35), 'stone-s': mix(stone, D, 0.32), 'stone-d': mix(stone, D, 0.55),
    water0: mix(sky0, D, 0.2), water1: mix(sky1, D, 0.35),
    sun0: mix(c.accent, '#FFFFFF', 0.62), sun1: mix(c.accent, '#FFFFFF', 0.12), sun2: mix(c.accent, D, 0.22), glow: mix(c.accent, '#FFFFFF', 0.3),
    hint: mix(sky0, '#FFFFFF', c.dark ? 0.75 : 0.9),
  };
  const back = mix(sky0, sky1, 0.5);
  const pick = (bgc, a, b) => (contrast(a, bgc) >= contrast(b, bgc) ? a : b);
  v.title = pick(back, mix(c.accent, '#FFFFFF', 0.9), mix(D, c.accent, 0.12));
  v['title-shadow'] = v.title === mix(D, c.accent, 0.12) ? 'transparent' : 'rgb(0 0 0 / .18)';
  v.body = pick(stone, mix(c.accent, '#FFFFFF', 0.9), D);
  v.hint = pick(v.sun1, v.hint, D);
  return v;
}
const paintVars = (el, c, ctx) => Object.entries(palette(c, ctx.mix, ctx.contrast)).forEach(([k, val]) => el.style.setProperty(`--fxpb-${k}`, val));

function fitBox(w, h) {
  const a = w / Math.max(1, h);
  const W = clamp(VB_H * a, MIN_W, MAX_W);
  const H = W / a;
  return { x: VB_W / 2 - W / 2, y: VB_H - H + Math.max(0, H - VB_H) * 0.35, w: W, h: H };
}

function build(stage, ctx, id) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxpb-root';
  root.innerHTML = `<svg class="fxpb-svg" viewBox="0 0 ${VB_W} ${VB_H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      ${defs(id)}<g class="fxpb-scene">${backdrop(id)}${temple(id)}${sphere(id)}</g></svg>
    <p class="fxpb-title">Solare<small>(sample)</small></p>
    <p class="fxpb-body">A quiet house built around one sun, in the dunes. (sample)</p>
    ${ctx.mini ? '' : '<div class="fxpb-hint" aria-hidden="true"><span>Scroll to discover</span><i></i></div>'}
    ${ctx.mini ? '' : '<div class="fx-scroller fxpb-scroll" tabindex="0" aria-label="Sun scene. Scroll to pull the camera back"><div class="fxpb-space"></div></div>'}`;
  if (ctx.mini) stage.classList.add('fx-mini');
  stage.append(style, root);
  paintVars(root, ctx.colors, ctx);
  const q = (s) => root.querySelector(s);
  return { style, root, svg: q('svg'), scene: q('.fxpb-scene'), haze: q('.fxpb-haze'), title: q('.fxpb-title'), body: q('.fxpb-body'), hint: q('.fxpb-hint'), scroller: q('.fxpb-scroll') };
}

/* ------------------------------------------------------------------ the rig: state + helpers shared by mount's parts */
function applyCamera(R) {
  const { S, el } = R;
  const b = S.box; const s = S0 ** (1 - S.p); const k = (S0 - s) / (S0 - 1);
  const sx = b.x + b.w / 2; const sy = b.y + b.h * START_Y;
  const tx = sx + (SUN.x - sx) * k; const ty = sy + (SUN.y - sy) * k;
  S.scale = s;
  el.scene.setAttribute('transform', `translate(${f1(tx)} ${f1(ty)}) scale(${s.toFixed(4)}) translate(${-SUN.x} ${-SUN.y})`);
  el.haze.setAttribute('opacity', (1 - smooth(clamp(S.p / HAZE_END, 0, 1))).toFixed(3));
  const t = outCubic(clamp((S.p - TITLE_FROM) / (1 - TITLE_FROM), 0, 1));
  const bo = outCubic(clamp((S.p - BODY_FROM) / (1 - BODY_FROM), 0, 1));
  S.titleO = t;
  el.title.style.opacity = t.toFixed(3); el.title.style.transform = `translateY(${f1((1 - t) * 9)}cqh)`;
  el.body.style.opacity = bo.toFixed(3); el.body.style.transform = `translateY(${f1((1 - bo) * 3)}cqh)`;
  if (el.hint) el.hint.style.opacity = String(clamp(1 - S.p * HINT_FADE, 0, 1));
}

/* pull back, hold, push in: a cheap self-playing loop for the card */
function miniTarget(S, now) {
  const ph = (((now - S.t0) * S.speed) % MINI_PERIOD) / MINI_PERIOD;
  return clamp(0.5 - 0.5 * Math.cos(ph * Math.PI * 2) * 1.3, 0, 1);
}

/* one rAF loop lerps the progress toward the scroll target (the scrub lag), then stops when settled */
function makeLoop(R) {
  const { S, ctx } = R;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - S.last) / 1000); S.last = now;
    if (ctx.mini) S.pT = miniTarget(S, now);
    S.p += (S.pT - S.p) * (1 - Math.exp(-dt * LERP * S.speed));
    ctx.frames.count++;
    const settled = !ctx.mini && Math.abs(S.pT - S.p) < SETTLE;
    if (settled) S.p = S.pT;
    applyCamera(R);
    S.raf = settled ? 0 : requestAnimationFrame(tick);
  };
  R.wake = () => { if (S.raf || ctx.reduced || document.hidden) return; S.last = performance.now(); S.raf = requestAnimationFrame(tick); };
  R.sleep = () => { cancelAnimationFrame(S.raf); S.raf = 0; };
}

/* fit the viewBox to the stage on every resize */
function wireResize(R) {
  const { stage, S, el } = R;
  const fit = () => {
    const r = stage.getBoundingClientRect(); S.box = fitBox(r.width, r.height);
    el.svg.setAttribute('viewBox', `${f1(S.box.x)} ${f1(S.box.y)} ${f1(S.box.w)} ${f1(S.box.h)}`);
    applyCamera(R); if (R.st) R.st.refresh();
  };
  const ro = new ResizeObserver(fit); ro.observe(stage); fit();
  return () => ro.disconnect();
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

/* Replay: back to the close-up, then scroll the inner scroller through to the end */
function replay(R) {
  const { S, ctx, el } = R;
  stopAuto(R);
  if (ctx.reduced) { S.p = S.pT = 1; applyCamera(R); return; }
  if (ctx.mini) { S.t0 = performance.now(); S.p = 0; R.wake(); return; }
  el.scroller.scrollTop = 0; S.p = S.pT = 0; applyCamera(R);
  if (R.st) R.st.update();
  const max = el.scroller.scrollHeight - el.scroller.clientHeight;
  R.auto = R.gsap.to(el.scroller, { scrollTop: max, duration: REPLAY_MS / 1000, delay: REPLAY_DELAY, ease: 'power2.inOut', onComplete: () => { R.auto = null; } });
  R.auto.timeScale(S.speed);
}

const readState = ({ S }) => ({
  progress: Math.round(S.p * 1000) / 1000, target: Math.round(S.pT * 1000) / 1000, done: S.p > 0.999, running: S.raf !== 0,
  scale: Math.round(S.scale * 1000) / 1000, titleOpacity: Math.round(S.titleO * 1000) / 1000,
});

/* ------------------------------------------------------------------ mount */
export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const interactive = !ctx.mini && !ctx.reduced;
  const ScrollTrigger = interactive ? await ctx.need('ScrollTrigger') : null;
  const done = ctx.reduced ? 1 : 0;
  const S = { p: done, pT: done, raf: 0, last: 0, t0: performance.now(), speed: ctx.speed, box: fitBox(16, 9), scale: S0, titleO: 0 };
  const R = { stage, ctx, gsap, S, el: build(stage, ctx, `fxpb${++uid}`), st: null, auto: null };
  makeLoop(R);
  const cleanups = [wireResize(R), wireScroll(R, ScrollTrigger)];
  if (ctx.mini) R.wake();
  return {
    replay: () => replay(R),
    setSpeed: (s) => { S.speed = s; if (R.auto) R.auto.timeScale(s); },
    setColors: (c) => paintVars(R.el.root, c, ctx),
    state: () => readState(R),
    destroy: () => {
      R.sleep(); stopAuto(R); cleanups.forEach((fn) => fn());
      R.el.root.remove(); R.el.style.remove(); stage.classList.remove('fx-mini');
    },
  };
}
