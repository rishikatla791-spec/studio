/* fx/effects/scroll-comic.js: a comic told in hand-inked panels, one per scroll step (reel 2, #1, the "nocturno" site).
 * Scrolling the inner scroller moves to the next step: the new panel rises in, its frame draws, its ink lines stroke on,
 * the hatching and flat fills fade in and its caption box types out, while the earlier panels shift into a page layout.
 * Ink is --fx-ink, the paper is a tone of the background and the accent is the one spot colour (the red disc). */
import { PANELS, panelSvg } from './scroll-comic/art.js';

const N = PANELS.length;
const STEP_LEAD = 0.85;          /* how far into the next step's scroll the panel starts (0.85 = 15% of a screen) */
const MINI_STEP = 1.7;           /* s between panels in the card preview */
const MINI_FIRST = 0.5;          /* s before the card preview's second panel */
const RELAYOUT = 0.8;            /* s for the earlier panels to shift */
const STAGGER = 0.28;            /* s between panels when several arrive at once */
const TYPE_RATE = 0.024;         /* s per caption character */
const INSET = 1;                 /* the small close-up panel that overlaps a corner */

/* page layouts in % of the page [x, y, w, h], one list per number of panels shown */
const WIDE = [
  [[4, 5, 92, 90]],
  [[4, 5, 92, 90], [2, 58, 26, 36]],
  [[4, 4, 60, 92], [2, 58, 22, 32], [66, 4, 31, 92]],
  [[4, 4, 52, 50], [2, 38, 18, 28], [58, 4, 39, 50], [4, 57, 58, 39]],
  [[4, 4, 52, 50], [2, 38, 18, 28], [58, 4, 39, 50], [4, 57, 44, 39], [50, 57, 47, 39]],
];
const TALL = [
  [[4, 4, 92, 92]],
  [[4, 4, 92, 92], [2, 60, 48, 28]],
  [[4, 3, 92, 46], [2, 34, 42, 19], [4, 51, 92, 46]],
  [[4, 3, 92, 30], [2, 20, 38, 16], [4, 35, 92, 30], [4, 67, 92, 30]],
  [[4, 3, 92, 30], [2, 20, 38, 16], [4, 35, 92, 30], [4, 67, 45, 30], [51, 67, 45, 30]],
];

const css = `
.fxsc-root { position: absolute; inset: 0; --fxsc-paper: color-mix(in srgb, var(--fx-bg) 88%, var(--fx-ink)); --fxsc-tone: color-mix(in srgb, var(--fx-muted) 78%, var(--fx-accent)); }
.fx-host[data-fx-tone="light"] .fxsc-root { --fxsc-paper: color-mix(in srgb, var(--fx-bg) 30%, #fff); --fxsc-tone: color-mix(in srgb, color-mix(in srgb, var(--fx-bg) 55%, var(--fx-muted)) 82%, var(--fx-accent)); }
.fxsc-track { position: relative; height: ${N * 100}cqh; }
.fxsc-root.is-still .fxsc-track { height: 100cqh; }
.fxsc-pin { position: sticky; top: 0; height: 100cqh; overflow: hidden; }
.fxsc-page { position: absolute; inset: 3cqmin 3cqmin 6cqmin; }
.fx-mini .fxsc-page { inset: 2cqmin; }
.fxsc-panel { position: absolute; margin: 0; overflow: hidden; background: var(--fxsc-paper); visibility: hidden; box-shadow: 0 0 0 .7cqmin var(--fx-bg); }
.fxsc-art { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxsc-art [data-draw] { fill: none; stroke: var(--fx-ink); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; }
.fxsc-h { fill: none; stroke: var(--fx-ink); stroke-width: .7; stroke-linecap: round; opacity: .85; }
.fxsc-ink-fill { fill: var(--fx-ink); } .fxsc-paper, .fxsc-paper-fill { fill: var(--fxsc-paper); }
.fxsc-tone { fill: var(--fxsc-tone); } .fxsc-spot { fill: var(--fx-accent); }
.fxsc-frame { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.fxsc-frame rect { x: 1px; y: 1px; width: calc(100% - 2px); height: calc(100% - 2px); fill: none; stroke: var(--fx-ink); stroke-width: 2.4px; stroke-dasharray: 1; }
.fxsc-cap { position: absolute; max-width: min(48%, 34ch); padding: .5em .7em; background: var(--fxsc-paper); color: var(--fx-ink); box-shadow: inset 0 0 0 1px var(--fx-ink);
  font: 500 clamp(8px, calc(.75cqw + .45cqh), 13px)/1.4 'Geist Mono', ui-monospace, monospace; letter-spacing: .04em; text-transform: uppercase; }
.fxsc-cap[data-at="tl"] { left: 3%; top: 4%; } .fxsc-cap[data-at="br"] { right: 3%; bottom: 4%; }
.fxsc-cap .fxsc-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.fxsc-cap .fxsc-typed::after { content: ""; display: inline-block; width: .5em; }
.fx-mini .fxsc-cap, .fx-mini .fxsc-ui { display: none; }
@container (max-width: 520px) { .fxsc-panel:not(.is-new) .fxsc-cap { display: none; } .fxsc-cap { max-width: 70%; } }
.fxsc-ui { position: absolute; left: 3cqmin; right: 3cqmin; bottom: 1cqmin; height: 5cqmin; display: flex; align-items: center; justify-content: space-between; pointer-events: none;
  font: 500 clamp(10px, 1.6cqmin, 13px)/1 'Geist Mono', ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; color: var(--fx-muted); }
.fxsc-hint { transition: opacity calc(.3s / var(--fx-speed, 1)); }
.fxsc-root.is-moved .fxsc-hint { opacity: 0; }
`;

function buildDom(stage, uid) {
  const root = document.createElement('div');
  root.className = 'fxsc-root';
  const panels = PANELS.map((p, i) => `
    <figure class="fxsc-panel" data-i="${i}" style="z-index:${i === INSET ? 9 : i + 1}">
      ${panelSvg(i, uid)}
      <svg class="fxsc-frame" aria-hidden="true" focusable="false"><rect pathLength="1"/></svg>
      <figcaption class="fxsc-cap" data-at="${p.at}"><span class="fxsc-typed" aria-hidden="true"></span><span class="fxsc-sr">${p.cap}</span></figcaption>
    </figure>`).join('');
  root.innerHTML = `<div class="fx-scroller" tabindex="0" role="region" aria-label="Comic in ${N} panels. Scroll to read the next panel.">
      <div class="fxsc-track"><div class="fxsc-pin"><div class="fxsc-page">${panels}</div>
        <div class="fxsc-ui" aria-hidden="true"><span class="fxsc-hint">Scroll to read on</span><span class="fxsc-count">1 / ${N}</span></div>
      </div></div></div>`;
  stage.append(root);
  const els = [...root.querySelectorAll('.fxsc-panel')].map((el) => ({
    el,
    frame: el.querySelector('.fxsc-frame rect'),
    draws: [...el.querySelectorAll('[data-draw]')],
    hatches: [...el.querySelectorAll('[data-hatch]')],
    fills: [...el.querySelectorAll('[data-fill]')],
    cap: el.querySelector('.fxsc-cap'),
    typed: el.querySelector('.fxsc-typed'),
    text: PANELS[Number(el.dataset.i)].cap,
    tl: null,
    done: false,
  }));
  return { root, els, scroller: root.querySelector('.fx-scroller'), count: root.querySelector('.fxsc-count') };
}

/* the reveal of one panel: rise in, frame, ink lines, hatching, fills, caption */
function revealTimeline(gsap, p, onFrame) {
  const chars = { n: 0 };
  const tl = gsap.timeline({ paused: true, onUpdate: onFrame, onComplete: () => { p.done = true; } });
  tl.fromTo(p.el, { autoAlpha: 0, yPercent: 7 }, { autoAlpha: 1, yPercent: 0, duration: 0.5, ease: 'power3.out' })
    .fromTo(p.frame, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut' }, 0.05)
    .fromTo(p.draws, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut', stagger: { amount: 0.6 } }, 0.25)
    .fromTo(p.hatches, { opacity: 0 }, { opacity: 0.85, duration: 0.4, ease: 'power2.out', stagger: 0.06 }, 0.85)
    .fromTo(p.fills, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.05 }, 1.0)
    .fromTo(p.cap, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power3.out' }, 1.0)
    .fromTo(chars, { n: 0 }, { n: p.text.length, duration: p.text.length * TYPE_RATE, ease: 'none', onUpdate: () => { p.typed.textContent = p.text.slice(0, Math.round(chars.n)); } }, 1.1);
  return tl;
}

function finishPanel(gsap, p) {
  if (p.tl) { p.tl.kill(); p.tl = null; }
  gsap.set(p.el, { autoAlpha: 1, yPercent: 0 });
  gsap.set([p.frame, ...p.draws], { strokeDashoffset: 0 });
  gsap.set(p.hatches, { opacity: 0.85 });
  gsap.set(p.fills, { opacity: 1 });
  gsap.set(p.cap, { autoAlpha: 1, y: 0 });
  p.typed.textContent = p.text;
  p.done = true;
}

const rectOf = ([x, y, w, h]) => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` });

/* ------------------------------------------------------------------ the stepper: S holds everything one mount needs */
const layoutsFor = (S) => (S.stage.clientWidth >= S.stage.clientHeight ? WIDE : TALL);
const trackTween = (S, t) => { t.timeScale(S.speed); S.live.add(t); t.eventCallback('onInterrupt', () => S.live.delete(t)); return t; };

function layout(S, n, instant) {
  const L = layoutsFor(S)[n - 1];
  S.els.slice(0, n).forEach((p, i) => {
    if (instant || !p.el.style.width) { S.gsap.set(p.el, rectOf(L[i])); return; }
    trackTween(S, S.gsap.to(p.el, { ...rectOf(L[i]), duration: RELAYOUT, ease: 'power3.inOut', overwrite: 'auto', onUpdate: S.onFrame, onComplete() { S.live.delete(this); } }));
  });
}

function hidePanel(S, p) {
  if (p.tl) { p.tl.kill(); S.live.delete(p.tl); p.tl = null; }
  p.done = false;
  trackTween(S, S.gsap.to(p.el, { autoAlpha: 0, yPercent: 4, duration: 0.25, ease: 'power2.in', overwrite: 'auto', onUpdate: S.onFrame, onComplete() { S.live.delete(this); } }));
}

function revealRange(S, from, to) {
  const first = Math.max(0, from + 1);
  for (let i = first; i <= to; i += 1) {
    const p = S.els[i];
    S.gsap.set(p.el, rectOf(layoutsFor(S)[to][i]));
    p.done = false;
    p.tl = trackTween(S, revealTimeline(S.gsap, p, S.onFrame));
    p.tl.eventCallback('onComplete', () => { p.done = true; S.live.delete(p.tl); });
    p.tl.delay((i - first) * STAGGER).play(0);
  }
}

/* move the comic to step `to`: hide what is past it, reveal what is new, shift the rest into the page */
function go(S, to) {
  to = Math.max(0, Math.min(N - 1, to));
  if (to === S.step) return;
  const from = S.step; S.step = to;
  S.dom.count.textContent = `${to + 1} / ${N}`;
  S.dom.root.classList.toggle('is-moved', to > 0);
  S.els.forEach((p, i) => p.el.classList.toggle('is-new', i === to));
  if (S.ctx.reduced) { layout(S, N, true); S.els.forEach((p) => finishPanel(S.gsap, p)); return; }
  S.els.slice(to + 1).forEach((p) => { if (p.el.style.visibility !== 'hidden' || p.tl) hidePanel(S, p); });
  revealRange(S, from, to);
  layout(S, to + 1, from < 0);
}

function reset(S) {
  S.calls.splice(0).forEach((c) => c.kill());
  S.live.forEach((t) => t.kill()); S.live.clear();
  S.els.forEach((p) => { p.tl = null; p.done = false; S.gsap.set(p.el, { autoAlpha: 0 }); p.typed.textContent = ''; });
  S.step = -1;
}

function start(S) {
  reset(S);
  if (S.ctx.reduced) { S.dom.root.classList.add('is-still'); go(S, N - 1); return; }
  S.dom.scroller.scrollTop = 0;
  go(S, 0);
  if (S.ctx.mini) {
    for (let i = 1; i < N; i += 1) S.calls.push(S.gsap.delayedCall((MINI_FIRST + (i - 1) * MINI_STEP) / S.speed, () => go(S, i)));
  } else if (S.st) S.st.update();
}

/* each scroll step past 15% of a screen moves to the next panel; snapping finishes the step */
function startScroll(S, ScrollTrigger) {
  S.st = ScrollTrigger.create({
    trigger: S.dom.root.querySelector('.fxsc-track'), scroller: S.dom.scroller, start: 'top top', end: 'bottom bottom',
    snap: { snapTo: 1 / (N - 1), duration: { min: 0.25, max: 0.6 }, ease: 'power2.inOut', delay: 0.05 },
    onUpdate: (self) => go(S, Math.floor(self.progress * (N - 1) + STEP_LEAD)),
  });
}

const readState = (S) => ({
  step: S.step, total: N,
  shown: S.els.filter((p) => p.el.style.visibility !== 'hidden').length,
  drawn: S.els.filter((p) => p.done).length,
  running: [...S.live].some((t) => t.isActive()),
  scroll: Math.round(S.dom.scroller.scrollTop),
  scrollMax: S.dom.scroller.scrollHeight - S.dom.scroller.clientHeight,
  captions: S.els.map((p) => p.typed.textContent.length),
});

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const ScrollTrigger = ctx.mini || ctx.reduced ? null : await ctx.need('ScrollTrigger');
  const style = document.createElement('style'); style.textContent = css;
  stage.append(style);
  if (ctx.mini) stage.classList.add('fx-mini');
  const dom = buildDom(stage, `fxsc${Math.random().toString(36).slice(2, 8)}`);
  let lastFrame = -1;
  const S = {
    gsap, ctx, stage, dom, els: dom.els, speed: ctx.speed, step: -1, st: null, live: new Set(), calls: [],
    onFrame: () => { if (gsap.ticker.frame !== lastFrame) { lastFrame = gsap.ticker.frame; ctx.frames.count += 1; } },
  };
  const ro = new ResizeObserver(() => { if (S.step >= 0) layout(S, ctx.reduced ? N : S.step + 1, true); if (S.st) ScrollTrigger.refresh(); });
  ro.observe(stage);
  start(S);
  if (ScrollTrigger) startScroll(S, ScrollTrigger);

  return {
    replay: () => start(S),
    setSpeed: (s) => { S.speed = s; S.live.forEach((t) => t.timeScale(s)); },
    setColors: () => {},                   /* everything paints from the --fx-* variables */
    state: () => readState(S),
    destroy: () => {
      reset(S);
      S.els.forEach((p) => gsap.killTweensOf([p.el, p.frame, ...p.draws, ...p.hatches, ...p.fills, p.cap]));
      if (S.st) S.st.kill();
      ro.disconnect();
      dom.root.remove(); style.remove(); stage.classList.remove('fx-mini');
    },
  };
}
