/* fx/effects/shape-morph.js: icon toggles whose shapes morph into each other with GSAP MorphSVGPlugin
 * (reel 1, #8: "For icon swaps"): play to pause, menu to close, plus to check, heart outline to filled heart.
 * The large icon mirrors the toggle you used last, and morphs across pairs too (menu straight into a heart).
 * Every icon is a filled path in a 24 box, so any shape can morph into any other. */

const MORPH = 0.55;           /* s per morph */
const PULSE = 0.45;           /* s for the press pulse */
const INTRO_GAP = 0.08;
const DEMO_AT = 0.9;          /* s after mount when the large icon shows its first swap */
const MINI_STEP = 0.9;        /* s between swaps in the card preview */
const BAR = 2.3;              /* stroke-like bar thickness, in the 24 box */
const HEART_PTS = 56;
const HEART_HOLE = 0.6;       /* inner heart scale for the outline */

/* ------------------------------------------------------------------ geometry: polygons -> path data */
const poly = (pts) => `M${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L')}Z`;
function bar(x1, y1, x2, y2, t = BAR) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const dx = (x2 - x1) / len; const dy = (y2 - y1) / len; const e = t * 0.4;
  const ax = x1 - dx * e; const ay = y1 - dy * e; const bx = x2 + dx * e; const by = y2 + dy * e;
  const nx = (-dy * t) / 2; const ny = (dx * t) / 2;
  return poly([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]);
}
function heartPts(scale, reverse) {
  const cx = 12; const cy = 11.6; const pts = [];
  for (let i = 0; i < HEART_PTS; i++) {
    const t = ((reverse ? HEART_PTS - i : i) / HEART_PTS) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    pts.push([cx + x * 0.62 * scale, cy + (y + 2.4) * 0.62 * scale]);
  }
  return pts;
}

const SHAPES = {
  play: poly([[7, 4.5], [13, 8.25], [13, 15.75], [7, 19.5]]) + poly([[13, 8.25], [19, 12], [19, 12], [13, 15.75]]),
  pause: poly([[6, 4.5], [10.4, 4.5], [10.4, 19.5], [6, 19.5]]) + poly([[13.6, 4.5], [18, 4.5], [18, 19.5], [13.6, 19.5]]),
  menu: bar(4, 6.5, 20, 6.5) + bar(4, 12, 20, 12) + bar(4, 17.5, 20, 17.5),
  close: bar(5.5, 5.5, 18.5, 18.5) + bar(12, 12, 12, 12) + bar(5.5, 18.5, 18.5, 5.5),
  plus: bar(12, 4.5, 12, 19.5) + bar(4.5, 12, 19.5, 12),
  check: bar(4.5, 12.5, 9.6, 17.6) + bar(9.6, 17.6, 19.5, 6.5),
  heartLine: poly(heartPts(1, false)) + poly(heartPts(HEART_HOLE, true)),
  heartFull: poly(heartPts(1, false)) + poly(heartPts(0.02, true)),
};
const PAIRS = [
  { key: 'play', off: 'play', on: 'pause', labels: ['Play', 'Pause'] },
  { key: 'menu', off: 'menu', on: 'close', labels: ['Open menu', 'Close menu'] },
  { key: 'add', off: 'plus', on: 'check', labels: ['Add', 'Added'] },
  { key: 'like', off: 'heartLine', on: 'heartFull', labels: ['Like', 'Liked'] },
];

const css = `
.fxsm-wrap { position: absolute; inset: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto; justify-items: center; align-items: center; gap: 3cqmin; padding: 5cqmin;
  font: 500 clamp(11px, .8cqw + 6px, 14px)/1.2 'Geist Mono', ui-monospace, monospace; color: var(--fx-muted); }
.fxsm-big { all: unset; box-sizing: border-box; display: grid; place-items: center; width: min(48cqh, 60cqw); aspect-ratio: 1; border-radius: 50%; cursor: pointer;
  background: var(--sm-plate); border: 1px solid var(--fx-line); touch-action: manipulation; }
.fxsm-big svg { width: 52%; height: 52%; overflow: visible; }
.fxsm-big path { fill: var(--fx-accent); }
.fxsm-row { display: flex; gap: clamp(10px, 3cqw, 40px); }
.fxsm-item { display: grid; justify-items: center; gap: .55em; }
.fxsm-tog { all: unset; box-sizing: border-box; display: grid; place-items: center; width: max(44px, min(13cqh, 15cqw)); aspect-ratio: 1; border-radius: 30%; cursor: pointer;
  background: var(--sm-plate); border: 1px solid var(--fx-line); color: var(--fx-ink); touch-action: manipulation;
  transition: border-color calc(150ms / var(--fx-speed, 1)) ease-out, background calc(150ms / var(--fx-speed, 1)) ease-out; }
.fxsm-tog:hover { border-color: var(--fx-muted); }
.fxsm-tog[aria-pressed="true"] { background: var(--fx-accent); border-color: var(--fx-accent); color: var(--fx-on-accent); }
.fxsm-tog svg { width: 52%; height: 52%; overflow: visible; }
.fxsm-tog path { fill: currentColor; }
.fxsm-cap { min-height: 1.2em; white-space: nowrap; }
.fx-reduced-sm .fxsm-tog { transition: none; }
.fx-mini .fxsm-wrap { grid-template-rows: 1fr; }
.fx-mini .fxsm-big { width: 70cqh; }
@container (max-height: 260px) { .fxsm-cap { display: none; } }
`;

function paintVars(el, c, mix) { el.style.setProperty('--sm-plate', c.dark ? mix(c.bg, '#FFFFFF', 0.06) : mix(c.bg, '#FFFFFF', 0.65)); }

function build(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxsm-wrap';
  const big = ctx.mini
    ? `<div class="fxsm-big" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${SHAPES.play}"/></svg></div>`
    : `<button type="button" class="fxsm-big" aria-pressed="false" aria-label="Play (large preview)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SHAPES.play}"/></svg></button>`;
  const row = ctx.mini ? '' : `<div class="fxsm-row" role="group" aria-label="Icon toggles">${PAIRS.map((p, i) => `
    <div class="fxsm-item"><button type="button" class="fxsm-tog" data-i="${i}" aria-pressed="false" aria-label="${p.labels[0]}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SHAPES[p.off]}"/></svg></button><span class="fxsm-cap" aria-hidden="true">${p.labels[0]}</span></div>`).join('')}</div>`;
  wrap.innerHTML = big + row;
  if (ctx.mini) stage.classList.add('fx-mini');
  if (ctx.reduced) stage.classList.add('fx-reduced-sm');
  stage.append(style, wrap);
  return { style, wrap, big: wrap.querySelector('.fxsm-big'), bigPath: wrap.querySelector('.fxsm-big path'),
    togs: [...wrap.querySelectorAll('.fxsm-tog')], caps: [...wrap.querySelectorAll('.fxsm-cap')] };
}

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

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  await ctx.need('MorphSVGPlugin');
  const ui = build(stage, ctx);
  paintVars(ui.wrap, ctx.colors, ctx.mix);
  const clock = makeClock(gsap, ctx.frames, ctx.speed);
  const pressed = PAIRS.map(() => false);
  let active = 0; let morphs = 0; let bigShape = 'play';

  const morphTo = (path, key) => {
    if (ctx.reduced) { gsap.killTweensOf(path); path.setAttribute('d', SHAPES[key]); return; }
    morphs++;
    clock.add(gsap.to(path, { morphSVG: SHAPES[key], duration: MORPH, ease: 'power3.inOut', overwrite: true }));
  };
  const pulse = (el) => { if (!ctx.reduced) clock.add(gsap.fromTo(el, { scale: 0.86 }, { scale: 1, duration: PULSE, ease: 'back.out(3)', overwrite: 'auto' })); };

  const labelBig = () => {
    if (ui.big.tagName !== 'BUTTON') return;
    ui.big.setAttribute('aria-pressed', String(pressed[active]));
    ui.big.setAttribute('aria-label', `${PAIRS[active].labels[pressed[active] ? 1 : 0]} (large preview)`);
  };
  const showBig = (i) => {
    const key = pressed[i] ? PAIRS[i].on : PAIRS[i].off;
    active = i; labelBig();
    if (key !== bigShape) { bigShape = key; morphTo(ui.bigPath, key); pulse(ui.big); }
  };
  const setPair = (i, on) => {
    pressed[i] = on;
    const tog = ui.togs[i];
    if (tog) {
      const label = PAIRS[i].labels[on ? 1 : 0];
      tog.setAttribute('aria-pressed', String(on)); tog.setAttribute('aria-label', label); ui.caps[i].textContent = label;
      morphTo(tog.querySelector('path'), on ? PAIRS[i].on : PAIRS[i].off); pulse(tog);
    }
    showBig(i);
  };

  const onRow = (e) => { const b = e.target.closest('.fxsm-tog'); if (b) { const i = Number(b.dataset.i); setPair(i, !pressed[i]); } };
  const onBig = () => setPair(active, !pressed[active]);
  ui.togs.forEach((t) => t.addEventListener('click', onRow));
  if (ui.big.tagName === 'BUTTON') ui.big.addEventListener('click', onBig);

  const miniLoop = () => {
    const tl = gsap.timeline();
    PAIRS.forEach((p, i) => {
      tl.call(() => { pressed[i] = true; showBig(i); }, null, (i * 2 + 1) * MINI_STEP);
      if (i < PAIRS.length - 1) tl.call(() => { pressed[i] = false; showBig(i + 1); }, null, (i * 2 + 2) * MINI_STEP);
    });
    clock.add(tl);
  };

  const play = () => {
    clock.kill();
    gsap.killTweensOf([ui.bigPath, ...ui.togs.map((t) => t.querySelector('path'))]);
    PAIRS.forEach((p, i) => {
      pressed[i] = false;
      const t = ui.togs[i]; if (!t) return;
      t.setAttribute('aria-pressed', 'false'); t.setAttribute('aria-label', p.labels[0]); ui.caps[i].textContent = p.labels[0];
      t.querySelector('path').setAttribute('d', SHAPES[p.off]);
    });
    ui.bigPath.setAttribute('d', SHAPES.play); bigShape = 'play'; active = 0; morphs = 0; labelBig();
    gsap.set([ui.big, ...ui.togs], { clearProps: 'transform,opacity' });
    if (ctx.reduced) return;
    const tl = gsap.timeline();
    tl.fromTo(ui.big, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(1.8)' }, 0);
    if (ui.togs.length) tl.fromTo(ui.togs, { scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(2)', stagger: INTRO_GAP }, 0.15);
    clock.add(tl);
    if (ctx.mini) miniLoop();
    else clock.add(gsap.delayedCall(DEMO_AT, () => setPair(0, true)));
  };

  play();

  return {
    replay: play,
    setSpeed: (s) => clock.setSpeed(s),
    setColors: (c) => paintVars(ui.wrap, c, ctx.mix),
    state: () => ({ pressed: [...pressed], active: PAIRS[active].key, bigShape, morphs, running: clock.running(),
      labels: ui.togs.map((t) => t.getAttribute('aria-label')) }),
    destroy: () => {
      clock.kill();
      ui.togs.forEach((t) => t.removeEventListener('click', onRow));
      ui.big.removeEventListener('click', onBig);
      ui.wrap.remove(); ui.style.remove(); stage.classList.remove('fx-mini', 'fx-reduced-sm');
    },
  };
}
