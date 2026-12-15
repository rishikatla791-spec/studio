/* fx/effects/burst.js: tap a heart and it squashes, stretches, fills with the accent and fires a burst of
 * confetti (dots, squiggles, little triangles) that flies out under gravity and fades, while the like count
 * rolls up by one (reel 1, #11: "Rewards a tap"). A second tap unlikes. Particles leave the DOM when done. */

const START_COUNT = 39644;
const PARTICLES = 14;
const SPEED_MIN = 380;        /* px/s at a 600px stage, scaled to the stage size */
const SPEED_MAX = 720;
const GRAVITY = 1100;         /* px/s^2 at a 600px stage */
const LIFE = 1.05;            /* s a particle lives */
const ROLL = 0.5;             /* s for a digit to roll */
const RING_DUR = 0.55;
const MINI_DELAY = 0.45;      /* s before the card preview taps itself */
const TYPES = ['dot', 'squiggle', 'tri', 'dot', 'squiggle', 'tri', 'arc'];

const HEART = 'M50 88 C20 66 6 50 8 32 C10 16 24 8 36 10 C44 11 48 17 50 22 C52 17 56 11 64 10 C76 8 90 16 92 32 C94 50 80 66 50 88Z';

const css = `
.fxbu-wrap { position: absolute; inset: 0; display: grid; place-content: center; grid-auto-flow: column; align-items: center; gap: 4cqmin;
  font-family: 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); }
.fxbu-btn { all: unset; position: relative; display: grid; place-items: center; width: min(30cqw, 42cqh); aspect-ratio: 1; cursor: pointer; border-radius: 50%;
  -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.fxbu-btn:focus-visible { outline: 2px solid var(--fx-accent); outline-offset: 4px; }
.fxbu-heart { width: 100%; height: 100%; overflow: visible; transform-origin: 50% 80%; }
.fxbu-fill { fill: var(--bu-off); stroke: var(--fx-muted); stroke-width: 3.5; transition: fill calc(160ms / var(--fx-speed, 1)) ease-out, stroke calc(160ms / var(--fx-speed, 1)) ease-out; }
.fxbu-face { fill: none; stroke: var(--fx-muted); stroke-width: 3.6; stroke-linecap: round; }
.fxbu-eye { fill: var(--fx-muted); stroke: none; }
.fxbu-shine { fill: none; stroke: #FFFFFF; stroke-width: 5; stroke-linecap: round; opacity: 0; }
.is-liked .fxbu-fill { fill: var(--fx-accent); stroke: var(--fx-accent); }
.is-liked .fxbu-face { stroke: var(--bu-face); }
.is-liked .fxbu-eye { fill: var(--bu-face); }
.is-liked .fxbu-shine { opacity: .5; }
.fxbu-ring { position: absolute; inset: 18%; border-radius: 50%; border: 2px solid var(--fx-accent); opacity: 0; pointer-events: none; }
.fxbu-layer { position: absolute; left: 50%; top: 50%; width: 0; height: 0; pointer-events: none; }
.fxbu-p { position: absolute; left: 0; top: 0; width: 0; height: 0; }
.fxbu-p svg { position: absolute; width: var(--s); height: var(--s); left: calc(var(--s) / -2); top: calc(var(--s) / -2); overflow: visible; }
.fxbu-count { display: grid; gap: .3em; }
.fxbu-num { display: flex; font: 600 min(10cqw, 15cqh)/1 'Geist Mono', ui-monospace, monospace; letter-spacing: -.04em; color: var(--fx-accent); font-variant-numeric: tabular-nums; }
.fxbu-slot { display: inline-block; height: 1em; overflow: hidden; position: relative; }
.fxbu-col { display: block; }
.fxbu-col > span { display: block; height: 1em; }
.fxbu-slot.is-sep { margin: 0 -.2em; }
.fxbu-label { font-size: clamp(11px, 1.6cqw, 15px); color: var(--fx-muted); }
@container (max-aspect-ratio: 1/1) { .fxbu-wrap { grid-auto-flow: row; justify-items: center; text-align: center; } .fxbu-btn { width: min(52cqw, 38cqh); } .fxbu-num { font-size: 13cqw; } }
.fx-mini .fxbu-label { display: none; }
.fx-reduced-bu .fxbu-fill { transition: none; }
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
const readable = (col, c, mix, contrast) => { let out = col; for (let t = 0.15; contrast(out, c.bg) < 2.2 && t < 1; t += 0.15) out = mix(col, c.ink, t); return out; };
function palette(c, mix, contrast) {
  return [c.accent, readable(rotateHue(c.accent, 150), c, mix, contrast), readable(rotateHue(c.accent, -70), c, mix, contrast), readable(rotateHue(c.accent, 60), c, mix, contrast)];
}
function paintVars(el, c, mix) {
  el.style.setProperty('--bu-off', c.dark ? mix(c.bg, '#FFFFFF', 0.08) : mix(c.bg, '#FFFFFF', 0.6));
  el.style.setProperty('--bu-face', mix(c.accent, '#000000', 0.55));
}

/* ------------------------------------------------------------------ particles */
function particleSVG(type, color) {
  if (type === 'dot') return `<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="${color}"/></svg>`;
  if (type === 'tri') return `<svg viewBox="0 0 20 20"><path d="M10 2 L18 17 H2Z" fill="${color}" stroke="${color}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  if (type === 'arc') return `<svg viewBox="0 0 20 20"><path d="M3 13 A8 8 0 0 1 17 13" fill="none" stroke="${color}" stroke-width="3.4" stroke-linecap="round"/></svg>`;
  return `<svg viewBox="0 0 30 20"><path d="M2 14 L8 5 L13 15 L19 5 L24 15 L28 7" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function build(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxbu-wrap';
  const tag = ctx.mini ? 'div' : 'button';
  const attrs = ctx.mini ? 'aria-hidden="true"' : 'type="button" aria-pressed="false"';
  wrap.innerHTML = `<${tag} class="fxbu-btn" ${attrs}>
      <span class="fxbu-ring" aria-hidden="true"></span>
      <svg class="fxbu-heart" viewBox="0 0 100 100" aria-hidden="true">
        <path class="fxbu-fill" d="${HEART}"/>
        <path class="fxbu-shine" d="M22 30 C24 22 30 19 35 19"/>
        <circle class="fxbu-eye" cx="38" cy="44" r="4"/><circle class="fxbu-eye" cx="62" cy="44" r="4"/>
        <path class="fxbu-face" d="M43 55 Q50 62 57 55"/>
      </svg>
      <span class="fxbu-layer" aria-hidden="true"></span>
    </${tag}>
    <div class="fxbu-count"><span class="fxbu-num" aria-hidden="true"></span><span class="fxbu-label">likes (sample)</span></div>`;
  if (ctx.mini) stage.classList.add('fx-mini');
  if (ctx.reduced) stage.classList.add('fx-reduced-bu');
  stage.append(style, wrap);
  return { style, wrap, btn: wrap.querySelector('.fxbu-btn'), heart: wrap.querySelector('.fxbu-heart'), ring: wrap.querySelector('.fxbu-ring'),
    layer: wrap.querySelector('.fxbu-layer'), num: wrap.querySelector('.fxbu-num') };
}

const fmt = (n) => n.toLocaleString('en-US');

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
  await ctx.need('Physics2DPlugin');
  const ui = build(stage, ctx);
  paintVars(ui.wrap, ctx.colors, ctx.mix);
  let colors = palette(ctx.colors, ctx.mix, ctx.contrast);
  const clock = makeClock(gsap, ctx.frames, ctx.speed);
  let liked = false; let count = START_COUNT; let spawned = 0; let bursts = 0;

  /* the number: each digit sits in a slot; a changed digit rolls its column up (or down when unliking) */
  const drawCount = (from, to) => {
    const a = fmt(from); const b = fmt(to);
    ui.num.replaceChildren();
    [...b].forEach((ch, i) => {
      const slot = document.createElement('span'); slot.className = ch === ',' ? 'fxbu-slot is-sep' : 'fxbu-slot';
      const old = a.length === b.length ? a[i] : ch;
      const col = document.createElement('span'); col.className = 'fxbu-col';
      const up = to > from;
      col.innerHTML = old !== ch ? (up ? `<span>${old}</span><span>${ch}</span>` : `<span>${ch}</span><span>${old}</span>`) : `<span>${ch}</span>`;
      slot.append(col); ui.num.append(slot);
      if (old === ch || ctx.reduced) { if (old !== ch) col.innerHTML = `<span>${ch}</span>`; return; }
      clock.add(gsap.fromTo(col, { yPercent: up ? 0 : -50 }, { yPercent: up ? -50 : 0, duration: ROLL, ease: 'back.out(1.4)', delay: i * 0.02 }));
    });
    if (ui.btn.tagName === 'BUTTON') ui.btn.setAttribute('aria-label', `${liked ? 'Unlike' : 'Like'}. ${fmt(to)} likes (sample)`);
  };

  const spawn = () => {
    const size = Math.min(stage.clientWidth, stage.clientHeight) / 600;
    const r0 = ui.btn.clientWidth * 0.28;
    for (let i = 0; i < PARTICLES; i++) {
      const p = document.createElement('span'); p.className = 'fxbu-p';
      const type = TYPES[i % TYPES.length];
      p.style.setProperty('--s', `${Math.round((type === 'squiggle' ? 34 : 18) * Math.max(0.6, size * 1.3))}px`);
      p.innerHTML = particleSVG(type, colors[i % colors.length]);
      ui.layer.append(p); spawned++;
      const angle = -90 + (i / PARTICLES) * 360 + gsap.utils.random(-12, 12);
      const rad = (angle * Math.PI) / 180;
      gsap.set(p, { x: Math.cos(rad) * r0, y: Math.sin(rad) * r0, rotation: gsap.utils.random(-180, 180), scale: 0 });
      const tl = gsap.timeline({ onComplete: () => p.remove() });
      tl.to(p, { physics2D: { velocity: gsap.utils.random(SPEED_MIN, SPEED_MAX) * size, angle, gravity: GRAVITY * size }, duration: LIFE, ease: 'none' }, 0)
        .to(p, { scale: 1, duration: 0.18, ease: 'back.out(3)' }, 0)
        .to(p, { rotation: `+=${gsap.utils.random(-220, 220)}`, duration: LIFE, ease: 'power2.out' }, 0)
        .to(p, { opacity: 0, duration: LIFE * 0.45, ease: 'power1.in' }, LIFE * 0.55);
      clock.add(tl);
    }
  };

  /* squash, stretch, settle on a spring; ring pulse; burst */
  const likeMotion = () => {
    bursts++;
    const tl = gsap.timeline();
    tl.to(ui.heart, { scaleX: 1.25, scaleY: 0.72, duration: 0.1, ease: 'power2.out' })
      .to(ui.heart, { scaleX: 0.86, scaleY: 1.2, duration: 0.12, ease: 'power2.out' })
      .to(ui.heart, { scaleX: 1, scaleY: 1, duration: 0.7, ease: 'elastic.out(1.1, 0.35)' });
    tl.fromTo(ui.ring, { scale: 0.6, opacity: 0.9 }, { scale: 1.6, opacity: 0, duration: RING_DUR, ease: 'power3.out' }, 0.08);
    tl.call(spawn, null, 0.1);
    clock.add(tl);
  };

  const toggle = () => {
    const from = count;
    liked = !liked; count = liked ? START_COUNT + 1 : START_COUNT;
    ui.btn.classList.toggle('is-liked', liked);
    if (ui.btn.tagName === 'BUTTON') ui.btn.setAttribute('aria-pressed', String(liked));
    drawCount(from, count);
    if (ctx.reduced) return;
    if (liked) likeMotion();
    else clock.add(gsap.fromTo(ui.heart, { scale: 0.82 }, { scale: 1, duration: 0.5, ease: 'back.out(2.2)' }));
  };

  const reset = () => {
    clock.kill(); ui.layer.replaceChildren();
    liked = false; count = START_COUNT; ui.btn.classList.remove('is-liked');
    if (ui.btn.tagName === 'BUTTON') ui.btn.setAttribute('aria-pressed', 'false');
    gsap.set([ui.heart, ui.ring], { clearProps: 'transform,opacity' });
    drawCount(count, count);
  };
  const intro = () => { if (!ctx.reduced) clock.add(gsap.fromTo(ui.heart, { scale: 0 }, { scale: 1, duration: 0.6, ease: 'back.out(2)' })); };

  ui.btn.addEventListener('click', toggle);
  reset(); intro();
  if (ctx.mini && !ctx.reduced) clock.add(gsap.delayedCall(MINI_DELAY, toggle));

  return {
    replay: () => { reset(); if (ctx.reduced) { toggle(); return; } clock.add(gsap.delayedCall(0.15, toggle)); },
    setSpeed: (s) => clock.setSpeed(s),
    setColors: (c) => { paintVars(ui.wrap, c, ctx.mix); colors = palette(c, ctx.mix, ctx.contrast); },
    state: () => ({ liked, count, spawned, bursts, particles: ui.layer.children.length, running: clock.running() }),
    destroy: () => {
      clock.kill(); ui.btn.removeEventListener('click', toggle);
      ui.wrap.remove(); ui.style.remove(); stage.classList.remove('fx-mini', 'fx-reduced-bu');
    },
  };
}
