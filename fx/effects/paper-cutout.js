/* fx/effects/paper-cutout.js: a paper-cutout collage (reel 2, #6, trevornoah.com).
 * A head cut from a photo sits in a torn white paper border, stuffed with paper cut-outs (a TV, a microphone, a ticket,
 * a speech bubble, a book, a play button). Scrolling the inner scroller pops them out of the head one by one with a
 * slight turn, scrubbed with a small lag, while a big title slides along behind the head. A fine pointer shifts every
 * piece a little by its depth. Colours: the ground is --fx-bg, the title and spot colour --fx-accent, the paper white. */
import { PHOTO, HEAD_VIEW, CLIP, PAPER, OBJECTS, objectSvg, stickerFilter } from './paper-cutout/pieces.js';

const TITLE = 'Arlo Vance';
const SCRUB = 0.6;              /* s of lag on the scrub */
const POP = 1;                  /* timeline units for one piece to pop */
const POP_GAP = 0.55;           /* timeline units between pieces */
const TITLE_SLIDE = 0.12;       /* the title starts this fraction of the stage to the right */
const TRACK_SCREENS = 3.2;      /* scroll length in screens */
const DEPTH_PX = 0.016;         /* pointer shift per unit of depth, as a fraction of the stage's short side */
const INTRO = 1.1;              /* s for the head to land and the pieces to settle in */
const MINI_RATE = 1.6;          /* the card preview plays the pop this much faster */
const STICKER = 3.4;            /* paper border, in object units */

const css = `
.fxpc-root { position: absolute; inset: 0; --fxpc-l: #F3F2EF; --fxpc-m: #B8BBC3; --fxpc-d: #23252C; --fxpc-hw: min(84cqw, 70cqh); --fxpc-drop: -4cqh; }
.fxpc-track { position: relative; height: ${TRACK_SCREENS * 100}cqh; }
.fxpc-root.is-still .fxpc-track { height: 100cqh; }
.fxpc-pin { position: sticky; top: 0; height: 100cqh; overflow: hidden; }
.fxpc-title { position: absolute; left: 0; right: 0; top: 5cqh; margin: 0; text-align: center; color: var(--fx-accent); white-space: nowrap;
  font: 700 min(15.5cqw, 27cqh)/.86 'Bricolage Grotesque', system-ui, sans-serif; letter-spacing: -.045em; }
.fxpc-note { position: absolute; right: 3cqmin; bottom: 2.5cqmin; font: 500 clamp(10px, 1.5cqmin, 13px)/1 'Geist Mono', ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; color: var(--fx-muted); }
@container (max-aspect-ratio: 1/1) { .fxpc-title { font-size: 22cqw; top: 4cqh; } .fxpc-root { --fxpc-hw: 66cqw; --fxpc-drop: -2cqh; } }
.fxpc-box { position: absolute; left: 50%; bottom: var(--fxpc-drop); width: var(--fxpc-hw); aspect-ratio: ${HEAD_VIEW.w} / ${HEAD_VIEW.h}; translate: -50% 0; }
.fxpc-head svg { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 1.1cqmin 1.4cqmin rgb(0 0 0 / .38)); }
.fxpc-o { position: absolute; translate: -50% -50%; will-change: transform; }
.fxpc-o svg { display: block; width: 100%; height: auto; overflow: visible; }
.fxpc-tin { display: inline-block; }
.fxpc-l { fill: var(--fxpc-l); } .fxpc-m { fill: var(--fxpc-m); } .fxpc-d { fill: var(--fxpc-d); } .fxpc-a { fill: var(--fx-accent); } .fxpc-w { fill: #fff; }
.fxpc-b { fill: color-mix(in srgb, var(--fx-accent) 38%, var(--fxpc-d)); }
.fxpc-sd { fill: none; stroke: var(--fxpc-d); } .fxpc-sm { fill: none; stroke: var(--fxpc-m); } .fxpc-son { fill: none; stroke: var(--fx-on-accent); }
.fxpc-tt { font: 800 22px/1 'Bricolage Grotesque', system-ui, sans-serif; letter-spacing: -.02em; fill: var(--fx-on-accent); }
.fxpc-ts { font: 600 9px/1 'Geist Mono', ui-monospace, monospace; fill: var(--fx-on-accent); }
.fxpc-tb { font: 800 34px/1 'Bricolage Grotesque', system-ui, sans-serif; fill: var(--fxpc-d); }
.fxpc-hint { position: absolute; left: 3cqmin; bottom: 2.5cqmin; font: 500 clamp(10px, 1.6cqmin, 13px)/1 'Geist Mono', ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; color: var(--fx-muted); transition: opacity calc(.3s / var(--fx-speed, 1)); }
.fxpc-root.is-moved .fxpc-hint, .fxpc-root.is-still .fxpc-hint, .fx-mini .fxpc-hint, .fx-mini .fxpc-note { opacity: 0; }
`;

function headSvg(uid, href) {
  const { x, y, w, h } = HEAD_VIEW;
  return `<svg viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="A paper cut-out of a woman's head, torn open at the top and stuffed with paper cut-outs">
    <defs><clipPath id="${uid}-clip"><path d="${CLIP}"/></clipPath></defs>
    <path d="${PAPER}" fill="#fff"/>
    <image href="${href}" x="0" y="0" width="${PHOTO.w}" height="${PHOTO.h}" clip-path="url(#${uid}-clip)"/>
  </svg>`;
}

function buildDom(stage, ctx, uid) {
  const root = document.createElement('div');
  root.className = 'fxpc-root';
  const objs = OBJECTS.map((o) => {
    const [l, t, w] = o.stuffed;
    return `<div class="fxpc-o" data-id="${o.id}" style="left:${l}%;top:${t}%;width:${w}%"><div class="fxpc-oi"><div class="fxpc-os">${objectSvg(o, `${uid}-st`)}</div></div></div>`;
  }).join('');
  const href = new URL(PHOTO.src, ctx.base).href;
  root.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${stickerFilter(`${uid}-st`, STICKER)}</defs></svg>
    <div class="fx-scroller" tabindex="0" role="region" aria-label="Paper collage. Scroll to pop the pieces out of the head.">
      <div class="fxpc-track"><div class="fxpc-pin">
        <div class="fxpc-depth fxpc-tw"><h2 class="fxpc-title"><span class="fxpc-tin">${TITLE}</span></h2></div>
        <div class="fxpc-box fxpc-objs">${objs}</div>
        <div class="fxpc-box fxpc-depth fxpc-hw"><div class="fxpc-head">${headSvg(uid, href)}</div></div>
        <span class="fxpc-hint" aria-hidden="true">Scroll</span><span class="fxpc-note">Sample name</span>
      </div></div>
    </div>`;
  stage.append(root);
  const q = (s) => root.querySelector(s);
  return {
    root, scroller: q('.fx-scroller'), box: q('.fxpc-objs'), titleWrap: q('.fxpc-tw'), title: q('.fxpc-tin'), headWrap: q('.fxpc-hw'), head: q('.fxpc-head'), headSvg: q('.fxpc-head svg'),
    objs: [...root.querySelectorAll('.fxpc-o')].map((el, i) => ({ el, inner: el.querySelector('.fxpc-oi'), pop: el.querySelector('.fxpc-os'), def: OBJECTS[i] })),
  };
}

/* how far a piece travels from its spot in the head to where it lands, in px */
function travel(dom, stage, o) {
  const W = stage.clientWidth; const H = stage.clientHeight;
  const bw = dom.box.offsetWidth; const bh = dom.box.offsetHeight;
  const [l, t] = o.def.stuffed;
  const [fx, fy] = W >= H ? o.def.wide : o.def.tall;
  return { x: fx * W - ((W - bw) / 2 + (l / 100) * bw), y: fy * H - (H - bh + (t / 100) * bh) };
}

function popTimeline(gsap, dom, stage, onFrame) {
  const tl = gsap.timeline({ paused: true, onUpdate: onFrame });
  dom.objs.forEach((o, i) => {
    const wide = () => stage.clientWidth >= stage.clientHeight;
    tl.fromTo(o.pop, { x: 0, y: 0, rotation: o.def.stuffed[3], scale: 1 }, {
      x: () => travel(dom, stage, o).x, y: () => travel(dom, stage, o).y,
      rotation: () => (wide() ? o.def.wide : o.def.tall)[2], scale: 1.12, duration: POP, ease: 'back.out(1.6)',
    }, i * POP_GAP);
  });
  const end = (dom.objs.length - 1) * POP_GAP + POP;
  tl.fromTo(dom.title, { x: () => stage.clientWidth * TITLE_SLIDE }, { x: 0, duration: end, ease: 'power2.out' }, 0)
    .fromTo(dom.head, { rotation: 0, y: 0 }, { rotation: -3, y: () => stage.clientHeight * 0.02, duration: end, ease: 'power1.inOut' }, 0);
  return tl;
}

function introTimeline(gsap, dom, onFrame) {
  return gsap.timeline({ onUpdate: onFrame })
    .fromTo(dom.headSvg, { yPercent: 60, rotation: 4 }, { yPercent: 0, rotation: 0, duration: INTRO * 0.8, ease: 'back.out(1.4)' }, 0)
    .fromTo(dom.objs.map((o) => o.inner), { scale: 0.3, yPercent: 60, autoAlpha: 0 }, { scale: 1, yPercent: 0, autoAlpha: 1, duration: 0.55, ease: 'back.out(1.8)', stagger: 0.07 }, INTRO * 0.35)
    .fromTo(dom.titleWrap, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.1);
}

/* a fine pointer shifts each piece by its depth: objects most, the head a little, the title the other way */
function wireDepth(gsap, stage, dom, onFrame) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return () => {};
  const layers = [
    ...dom.objs.map((o) => ({ el: o.el, d: o.def.depth })),
    { el: dom.headWrap, d: 0.6 }, { el: dom.titleWrap, d: -0.5 },
  ].map((l) => ({ ...l, x: gsap.quickTo(l.el, 'x', { duration: 0.6, ease: 'power3.out', onUpdate: onFrame }), y: gsap.quickTo(l.el, 'y', { duration: 0.6, ease: 'power3.out', onUpdate: onFrame }) }));
  const move = (e) => {
    const r = stage.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1; const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    const unit = Math.min(r.width, r.height) * DEPTH_PX;
    layers.forEach((l) => { l.x(-nx * l.d * unit); l.y(-ny * l.d * unit); });
  };
  const leave = () => layers.forEach((l) => { l.x(0); l.y(0); });
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerleave', leave);
  return () => { stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerleave', leave); gsap.killTweensOf(layers.map((l) => l.el)); };
}

/* what the tests read: how far the pop has scrubbed and how many pieces are fully out */
function readState(dom, tl, intro, st, ctx) {
  const t = tl.progress() * tl.duration();
  const tw = st && st.getTween();
  return {
    progress: Math.round(tl.progress() * 1000) / 1000,
    popped: dom.objs.filter((o, i) => t >= i * POP_GAP + POP - 1e-6).length,
    total: dom.objs.length,
    introDone: ctx.reduced || (intro ? intro.progress() === 1 : false),
    running: !!((intro && intro.isActive()) || tl.isActive() || (tw && tw.isActive())),
    scroll: Math.round(dom.scroller.scrollTop),
    scrollMax: dom.scroller.scrollHeight - dom.scroller.clientHeight,
  };
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const ScrollTrigger = ctx.mini || ctx.reduced ? null : await ctx.need('ScrollTrigger');
  const style = document.createElement('style'); style.textContent = css;
  stage.append(style);
  if (ctx.mini) stage.classList.add('fx-mini');
  const uid = `fxpc${Math.random().toString(36).slice(2, 8)}`;
  const dom = buildDom(stage, ctx, uid);
  let speed = ctx.speed; let lastFrame = -1; let intro = null; let st = null;
  const onFrame = () => { if (gsap.ticker.frame !== lastFrame) { lastFrame = gsap.ticker.frame; ctx.frames.count += 1; } };
  const tl = popTimeline(gsap, dom, stage, onFrame);

  if (ScrollTrigger) {
    st = ScrollTrigger.create({
      trigger: dom.root.querySelector('.fxpc-track'), scroller: dom.scroller, start: 'top top', end: 'bottom bottom',
      animation: tl, scrub: SCRUB, invalidateOnRefresh: true,
      onUpdate: (self) => dom.root.classList.toggle('is-moved', self.progress > 0.02),
    });
  }
  const start = () => {
    if (intro) intro.kill();
    if (ctx.reduced) { dom.root.classList.add('is-still'); tl.progress(1); return; }
    if (st) { dom.scroller.scrollTop = 0; st.update(); const tw = st.getTween(); if (tw) tw.progress(1); }
    tl.pause().progress(0);
    intro = introTimeline(gsap, dom, onFrame).timeScale(speed);
    if (ctx.mini) intro.eventCallback('onComplete', () => tl.timeScale(speed * MINI_RATE).play(0));
  };
  const unDepth = ctx.reduced || ctx.mini ? () => {} : wireDepth(gsap, stage, dom, onFrame);
  const ro = new ResizeObserver(() => { tl.invalidate(); if (st) st.refresh(); else tl.progress(tl.progress()); });
  ro.observe(stage);
  start();

  return {
    replay: start,
    setSpeed: (s) => { speed = s; if (intro) intro.timeScale(s); if (ctx.mini) tl.timeScale(s * MINI_RATE); },
    setColors: () => {},                   /* everything paints from the --fx-* variables */
    state: () => readState(dom, tl, intro, st, ctx),
    destroy: () => {
      if (intro) intro.kill();
      if (st) st.kill();
      tl.kill();
      unDepth();
      ro.disconnect();
      gsap.killTweensOf([dom.head, dom.headSvg, dom.title, dom.titleWrap, ...dom.objs.flatMap((o) => [o.el, o.inner, o.pop])]);
      dom.root.remove(); style.remove(); stage.classList.remove('fx-mini');
    },
  };
}
