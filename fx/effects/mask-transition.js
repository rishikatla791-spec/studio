/* fx/effects/mask-transition.js: an index of projects; opening one grows a circular mask out of its round thumbnail until the
 * project view fills the stage, and Back shrinks it home (reel 1, #6: "For opening a project").
 * Technique: the project view sits on top with clip-path: circle(r at x y). x and y are the clicked thumbnail's centre, r is tweened
 * by GSAP from the thumbnail's radius to the distance of the farthest corner, while the image grid inside settles from a zoom. */

const PREVIEWS = ['landing', 'portfolio', 'case-study', 'dashboard', 'deck', 'story', 'newsletter', 'imagery', 'posts',
  'components', 'card', 'letterhead', 'photos', 'slides', 'voice', '404'];
const PROJECTS = [
  { name: 'Northlight', kind: 'Identity', year: '2026' },
  { name: 'Field Notes', kind: 'Editorial', year: '2025' },
  { name: 'Low Tide', kind: 'Web', year: '2025' },
  { name: 'Common Ground', kind: 'Campaign', year: '2024' },
];
const GRID = 6;                 /* images per project */
const OPEN = 1.05;              /* s at 1x */
const CLOSE = 0.8;              /* exits are faster */
const ZOOM = 1.22;              /* the grid starts this much bigger and settles */
const MINI_HOLD = 1.3;          /* s a card holds open */

const css = `
.fxmk-root { position: absolute; inset: 0; font-family: var(--font-text, 'Plus Jakarta Sans', system-ui, sans-serif); }
.fxmk-index { position: absolute; inset: 0; display: grid; grid-template-rows: auto 1fr; padding: 5cqh 5cqw; gap: 3cqh; background: var(--fx-accent); color: var(--fx-on-accent); }
.fxmk-top { display: flex; justify-content: space-between; align-items: baseline; gap: 3cqw; }
.fxmk-h { margin: 0; font: 600 clamp(22px, 6cqw, 84px)/.92 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.04em; }
.fxmk-lede { margin: 0; max-width: 30ch; font: 500 clamp(10px, 1.2cqw, 14px)/1.45 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .04em; text-transform: uppercase; opacity: .8; text-align: right; }
.fxmk-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 2cqw; align-content: center; }
.fxmk-item { display: grid; justify-items: center; gap: 1.6cqh; width: 100%; min-height: 44px; padding: 1.4cqh 1cqw; border: 0; border-radius: 2cqmin; background: transparent; color: inherit; font: inherit; cursor: pointer; transition: background .15s; }
.fxmk-item:hover { background: color-mix(in srgb, var(--fx-on-accent) 10%, transparent); }
.fxmk-item:focus-visible { outline-color: var(--fx-on-accent); }
.fxmk-thumb { width: clamp(44px, 21cqmin, 200px); aspect-ratio: 1; border-radius: 50%; overflow: hidden; box-shadow: 0 0 0 2px color-mix(in srgb, var(--fx-on-accent) 35%, transparent); transition: transform .15s; }
.fxmk-item:hover .fxmk-thumb { transform: scale(1.05); }
.fxmk-thumb img, .fxmk-cell img { width: 100%; height: 100%; object-fit: cover; display: block; }
.fxmk-name { font: 600 clamp(13px, 2.2cqw, 28px)/1.05 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.02em; text-align: center; }
.fxmk-meta { font: 500 clamp(9px, 1cqw, 12px)/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .06em; text-transform: uppercase; opacity: .75; }
.fxmk-view { position: absolute; inset: 0; display: grid; grid-template-rows: auto 1fr; gap: 2.4cqh; padding: 3cqh 3cqw;
  background: color-mix(in srgb, var(--fx-bg) 16%, #0B0B0E); color: #F4F4F6; visibility: hidden; clip-path: circle(0 at 50% 50%); }
.fxmk-bar { display: flex; align-items: center; gap: 2cqw; }
.fxmk-back { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; gap: 8px; padding: 0 16px 0 12px; border: 0; border-radius: 99px;
  background: var(--fx-accent); color: var(--fx-on-accent); font: 600 14px/1 var(--font-text, system-ui, sans-serif); cursor: pointer; transition: transform .15s; }
.fxmk-back:hover { transform: translateX(-2px); }
.fxmk-back svg { width: 16px; height: 16px; }
.fxmk-title { margin: 0; font: 600 clamp(16px, 3.2cqw, 40px)/1 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.03em; }
.fxmk-vmeta { margin-left: auto; font: 500 clamp(9px, 1.1cqw, 13px)/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .06em; text-transform: uppercase; opacity: .7; }
.fxmk-grid { display: grid; grid-template-columns: 1fr 1.4fr 1fr; grid-template-rows: 1fr 1fr; gap: 1.6cqmin; min-height: 0; transform-origin: var(--ox, 50%) var(--oy, 50%); }
.fxmk-cell { min-height: 0; border-radius: 1.2cqmin; overflow: hidden; background: #1A1A1F; }
@container (max-aspect-ratio: 1/1) {
  .fxmk-top { flex-direction: column; } .fxmk-lede { text-align: left; }
  .fxmk-list { grid-template-columns: 1fr 1fr; gap: 3cqw; } .fxmk-thumb { width: clamp(44px, 24cqw, 150px); } .fxmk-name { font-size: clamp(14px, 5cqw, 26px); }
  .fxmk-grid { grid-template-columns: 1fr 1fr; grid-template-rows: repeat(3, 1fr); } .fxmk-vmeta { display: none; }
}
@container (max-height: 240px) { .fxmk-lede, .fxmk-meta { display: none; } .fxmk-index { gap: 1cqh; } }
`;

const img = (base, name) => `${base}templates/previews/${name}.webp`;
const projImages = (i) => Array.from({ length: GRID }, (_, k) => PREVIEWS[(i * 4 + k) % PREVIEWS.length]);

function buildDom(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxmk-root';
  const items = PROJECTS.map((p, i) => `<li><button type="button" class="fxmk-item" data-i="${i}" aria-label="Open ${p.name}, ${p.kind} ${p.year}">
      <span class="fxmk-thumb"><img src="${img(ctx.base, projImages(i)[0])}" alt="" decoding="async"></span>
      <span class="fxmk-name">${p.name}</span><span class="fxmk-meta">${p.kind} / ${p.year}</span></button></li>`).join('');
  root.innerHTML = `<section class="fxmk-index"><div class="fxmk-top"><h3 class="fxmk-h">Index</h3>
      <p class="fxmk-lede">Selected work. Four projects (sample).</p></div><ul class="fxmk-list">${items}</ul></section>
    <section class="fxmk-view" aria-hidden="true"><div class="fxmk-bar"><button type="button" class="fxmk-back" aria-label="Back to the index">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>Back</button>
      <h3 class="fxmk-title"></h3><span class="fxmk-vmeta"></span></div><div class="fxmk-grid"></div></section>`;
  stage.append(style, root);
  const q = (s) => root.querySelector(s);
  return { style, root, view: q('.fxmk-view'), grid: q('.fxmk-grid'), back: q('.fxmk-back'), title: q('.fxmk-title'), vmeta: q('.fxmk-vmeta'),
    items: [...root.querySelectorAll('.fxmk-item')] };
}

function fillView(el, i, base) {
  const p = PROJECTS[i];
  el.title.textContent = p.name;
  el.vmeta.textContent = `${p.kind} / ${p.year} / sample`;
  el.grid.innerHTML = projImages(i).map((n) => `<div class="fxmk-cell"><img src="${img(base, n)}" alt="" decoding="async"></div>`).join('');
}

/* the circle: centre on the thumbnail, end radius reaches the farthest corner */
function circleGeom(stage, thumb) {
  const s = stage.getBoundingClientRect(); const t = thumb.getBoundingClientRect();
  const x = t.left + t.width / 2 - s.left; const y = t.top + t.height / 2 - s.top;
  const far = Math.max(Math.hypot(x, y), Math.hypot(s.width - x, y), Math.hypot(x, s.height - y), Math.hypot(s.width - x, s.height - y));
  return { x, y, r0: t.width / 2, r1: far + 2 };
}

/* open: the circle grows from the thumbnail while the grid settles from a zoom */
function growTl(gsap, { el, m, to, paint, ctx, onDone }) {
  return gsap.timeline({ onUpdate: () => { ctx.frames.count++; }, onComplete: onDone })
    .to(m, { r: to, duration: OPEN, ease: 'power3.inOut', onUpdate: paint }, 0)
    .fromTo(el.grid, { scale: ZOOM }, { scale: 1, duration: OPEN + 0.25, ease: 'power3.out' }, 0)
    .fromTo(el.grid.children, { autoAlpha: 0.4 }, { autoAlpha: 1, duration: 0.6, stagger: 0.04, ease: 'power2.out' }, 0.15);
}
/* back: the circle shrinks home to the thumbnail, then closes */
function shrinkTl(gsap, { el, m, to, paint, ctx, onDone }) {
  return gsap.timeline({ onUpdate: () => { ctx.frames.count++; }, onComplete: onDone })
    .to(m, { r: to, duration: CLOSE, ease: 'power3.inOut', onUpdate: paint }, 0)
    .to(el.grid, { scale: ZOOM * 0.9, duration: CLOSE, ease: 'power3.in' }, 0)
    .to(m, { r: 0, duration: 0.18, ease: 'power2.in', onUpdate: paint });
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const el = buildDom(stage, ctx);
  let speed = ctx.speed; let tl = null; let open = -1; let last = 0; const m = { r: 0 }; let g = { x: 0, y: 0, r0: 0, r1: 0 };

  const paintClip = () => { el.view.style.clipPath = `circle(${m.r.toFixed(1)}px at ${g.x.toFixed(1)}px ${g.y.toFixed(1)}px)`; };
  const setOrigin = () => { const gr = el.grid.getBoundingClientRect(); const s = stage.getBoundingClientRect();
    el.grid.style.setProperty('--ox', `${g.x - (gr.left - s.left)}px`); el.grid.style.setProperty('--oy', `${g.y - (gr.top - s.top)}px`); };
  const shown = (on) => { el.view.style.visibility = on ? 'visible' : 'hidden'; el.view.setAttribute('aria-hidden', String(!on)); el.view.inert = !on; };

  const openProject = (i, { focus = true } = {}) => {
    if (tl) tl.progress(1);
    open = i; last = i; fillView(el, i, ctx.base); g = circleGeom(stage, el.items[i].querySelector('.fxmk-thumb'));
    shown(true); setOrigin();
    if (ctx.reduced) { m.r = g.r1; paintClip(); gsap.set(el.grid, { scale: 1 }); if (focus) el.back.focus(); return; }
    m.r = g.r0; paintClip();
    tl = growTl(gsap, { el, m, to: g.r1, paint: paintClip, ctx, onDone: () => { if (focus) el.back.focus({ preventScroll: true }); } }).timeScale(speed);
  };

  const closeProject = ({ focus = true } = {}) => {
    if (open < 0) return;
    if (tl) tl.progress(1);
    const i = open; open = -1;
    g = circleGeom(stage, el.items[i].querySelector('.fxmk-thumb')); setOrigin();
    const done = () => { shown(false); if (focus) el.items[i].focus({ preventScroll: true }); };
    if (ctx.reduced) { m.r = 0; paintClip(); done(); return; }
    tl = shrinkTl(gsap, { el, m, to: g.r0, paint: paintClip, ctx, onDone: done }).timeScale(speed);
  };

  const onClick = (e) => { const b = e.target.closest('.fxmk-item'); if (b) openProject(Number(b.dataset.i)); else if (e.target.closest('.fxmk-back')) closeProject(); };
  el.root.addEventListener('click', onClick);

  let introTl = null;
  const intro = () => {
    if (tl) tl.kill(); if (introTl) introTl.kill();
    open = -1; m.r = 0; paintClip(); shown(false); gsap.set(el.items, { clearProps: 'all' });
    if (ctx.reduced) return;
    introTl = gsap.timeline({ onUpdate: () => { ctx.frames.count++; } });
    introTl.from(el.items, { y: 28, autoAlpha: 0, duration: 0.7, stagger: 0.07, ease: 'power3.out' });
    if (ctx.mini) {
      introTl.add(() => openProject(1, { focus: false }), '+=0.3');
      introTl.add(() => closeProject({ focus: false }), `+=${OPEN + MINI_HOLD}`);
      introTl.add(() => introTl.restart(), `+=${CLOSE + 0.8}`);
    }
    introTl.timeScale(speed);
  };
  intro();

  return {
    replay: intro,
    open: openProject,
    close: closeProject,
    setSpeed: (s) => { speed = s; if (tl) tl.timeScale(s); if (introTl) introTl.timeScale(s); },
    setColors: () => {},
    state: () => ({ open: open >= 0, project: open >= 0 ? PROJECTS[open].name : null, last: PROJECTS[last].name,
      radius: Math.round(m.r), target: Math.round(g.r1), running: !!((tl && tl.isActive()) || (introTl && introTl.isActive())), done: !(tl && tl.isActive()) }),
    destroy: () => { if (tl) tl.kill(); if (introTl) introTl.kill(); gsap.killTweensOf([el.grid, el.items, m]); el.root.removeEventListener('click', onClick); el.style.remove(); el.root.remove(); },
  };
}
