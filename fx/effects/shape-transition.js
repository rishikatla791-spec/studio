/* fx/effects/shape-transition.js: four coloured bands sweep in to cover the old page, then fold up into the four colour columns
 * of the new page, so the load is hidden inside the transition (reel 1, #12: "Hides the page load").
 * Technique: each band is a full-stage layer with clip-path: polygon(4 corners). Every corner tweens on its own delay, which gives
 * the slanted leading edges; on the way out each band's corners travel to the measured box of its matching column on the new page. */

const OLD_NAMES = ['Slate', 'Kelp', 'Mist', 'Harbour wall'];
const SWATCHES = [
  { name: 'Russet', note: 'Warm red' },
  { name: 'Quince', note: 'Ochre' },
  { name: 'Perry', note: 'Pale straw' },
  { name: 'Bramble', note: 'Deep berry' },
];
const HOLD = 0.5;          /* s the old page shows before the sweep */
const IN = 0.75;           /* s per band, in */
const IN_STAGGER = 0.09;
const COVER = 0.25;        /* s fully covered: the "load" */
const OUT = 1.15;          /* s per band, folding into its column */
const OUT_STAGGER = 0.08;
const IN_DELAYS = [0, 0, 0, 0.1];          /* TL TR BR BL: the bottom-left trails, so the leading edge slants */
const OUT_DELAYS = [0.14, 0.2, 0.04, 0];     /* the top corners lift last, so each band pulls up into its column */

const css = `
.fxsh-root { position: absolute; inset: 0; font-family: var(--font-text, 'Plus Jakarta Sans', system-ui, sans-serif); }
.fxsh-page { position: absolute; inset: 0; display: grid; grid-template-rows: auto 1fr; padding: 3.2cqh 4cqw 4cqh; gap: 3cqh; background: var(--fx-bg); color: var(--fx-ink); }
.fxsh-nav { display: flex; align-items: center; gap: 2.4cqw; font-size: clamp(10px, 1.1cqw, 13px); }
.fxsh-brand { font: 600 clamp(12px, 1.6cqw, 19px)/1 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.01em; margin-right: auto; }
.fxsh-nav span:not(.fxsh-brand) { color: var(--fx-muted); }
.fxsh-hero { display: grid; grid-template-columns: .9fr 1.1fr; gap: 4cqw; min-height: 0; }
.fxsh-copy { align-self: center; display: grid; gap: 1.8cqh; max-width: 40ch; }
.fxsh-eyebrow { font: 500 clamp(9px, 1.05cqw, 12px)/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .06em; text-transform: uppercase; color: var(--fx-muted); }
.fxsh-title { margin: 0; font: 650 clamp(30px, 8.4cqw, 120px)/.9 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.045em; }
.fxsh-p { margin: 0; font-size: clamp(11px, 1.35cqw, 17px); line-height: 1.5; color: var(--fx-ink); opacity: .8; }
.fxsh-ctas { display: flex; flex-wrap: wrap; gap: 1.2cqw; align-items: center; }
.fxsh-cta { min-height: 36px; display: inline-flex; align-items: center; padding: 0 1.4em; border-radius: 6px; background: var(--fx-ink); color: var(--fx-bg); font-size: clamp(11px, 1.1cqw, 14px); font-weight: 600; }
.fxsh-link { font-size: clamp(11px, 1.1cqw, 14px); text-decoration: underline; text-underline-offset: 3px; }
.fxsh-cols { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.4cqw; min-height: 0; }
.fxsh-col { display: grid; grid-template-rows: 1fr auto; gap: 1cqh; min-height: 0; }
.fxsh-sw { border-radius: 2px; min-height: 0; }
.fxsh-lab { font-size: clamp(9px, 1cqw, 12px); line-height: 1.3; } .fxsh-lab b { display: block; font-weight: 600; } .fxsh-lab span { color: var(--fx-muted); }
.fxsh-band { position: absolute; inset: 0; clip-path: polygon(100% 0, 100% 0, 100% 0, 100% 0); pointer-events: none; }
@container (max-aspect-ratio: 1/1) {
  .fxsh-hero { grid-template-columns: 1fr; grid-template-rows: auto 1fr; } .fxsh-copy { align-self: start; }
  .fxsh-nav span:not(.fxsh-brand):not(:last-child) { display: none; } .fxsh-title { font-size: clamp(30px, 15cqw, 90px); }
}
@container (max-height: 260px) { .fxsh-p, .fxsh-lab span { display: none; } }
.fx-mini .fxsh-ctas, .fx-mini .fxsh-lab { display: none; }
`;

/* ------------------------------------------------------------------ palette: four bands from the accent */
function hsl(hex) {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16 & 255) / 255; const g = (n >> 8 & 255) / 255; const b = (n & 255) / 255;
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2; const d = mx - mn;
  if (!d) return [0, 0, l];
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d / (1 - Math.abs(2 * l - 1)), l];
}
function hex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs((h / 60) % 2 - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
function bandColours(c, mix) {
  const [h, s] = hsl(c.accent); const sat = Math.min(0.75, Math.max(0.3, s));
  const ochre = hex((h + 28) % 360, sat, 0.55);
  return [hex(h, sat, 0.44), ochre, mix(ochre, '#FFFFFF', 0.55), mix(hex((h + 340) % 360, sat, 0.3), '#000000', 0.25)];
}
function oldColours(c, mix) { return [mix(c.bg, c.ink, 0.5), mix(c.bg, c.accent, 0.35), mix(c.bg, c.ink, 0.18), mix(c.bg, c.ink, 0.75)]; }

function pageHtml(title, eyebrow, copy, cls, names) {
  return `<section class="fxsh-page ${cls}"><nav class="fxsh-nav"><span class="fxsh-brand">Pip &amp; Press</span><span>Collections</span><span>Colour advice</span><span>Basket 2</span></nav>
    <div class="fxsh-hero"><div class="fxsh-copy"><span class="fxsh-eyebrow">${eyebrow}</span><h3 class="fxsh-title">${title}</h3><p class="fxsh-p">${copy}</p>
      <div class="fxsh-ctas"><span class="fxsh-cta">Order 4 sample pots</span><span class="fxsh-link">Next collection</span></div></div>
      <div class="fxsh-cols">${SWATCHES.map((w, i) => `<div class="fxsh-col"><div class="fxsh-sw"></div><div class="fxsh-lab"><b>${names ? names[i] : w.name}</b><span>${names ? 'Sample pot' : w.note}</span></div></div>`).join('')}</div></div></section>`;
}

function buildDom(stage) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxsh-root'; root.setAttribute('role', 'img');
  root.setAttribute('aria-label', 'A shop page loads behind four sweeping colour bands that fold into the new page\'s colour columns.');
  root.innerHTML = pageHtml('Harbour', 'Collection 03 of 06 (sample)', 'Blues and greens mixed from a grey sea wall. Sample pot £4.50.', 'fxsh-old', OLD_NAMES)
    + pageHtml('Orchard', 'Collection 04 of 06 (sample)', 'Reds and golds from a cider farm in October. Sample pot £4.50.', 'fxsh-new')
    + SWATCHES.map(() => '<div class="fxsh-band"></div>').join('');
  stage.append(style, root);
  const old = root.querySelector('.fxsh-old'); const nu = root.querySelector('.fxsh-new');
  return { style, root, old, nu, bands: [...root.querySelectorAll('.fxsh-band')], newCols: [...nu.querySelectorAll('.fxsh-sw')],
    oldCols: [...old.querySelectorAll('.fxsh-sw')], newCopy: nu.querySelectorAll('.fxsh-copy > *, .fxsh-lab') };
}

function paint(el, c, mix) {
  const b = bandColours(c, mix); const o = oldColours(c, mix);
  el.bands.forEach((n, i) => { n.style.background = b[i]; });
  el.newCols.forEach((n, i) => { n.style.background = b[i]; });
  el.oldCols.forEach((n, i) => { n.style.background = o[i]; });
}

/* corners [TL, TR, BR, BL] in % of the stage; each corner runs on its own delay */
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function polygon(A, B, p, delays, ease) {
  const span = 1 - Math.max(...delays);
  return `polygon(${A.map((a, k) => {
    const t = ease(clamp01((p - delays[k]) / span));
    return `${(a[0] + (B[k][0] - a[0]) * t).toFixed(2)}% ${(a[1] + (B[k][1] - a[1]) * t).toFixed(2)}%`;
  }).join(', ')})`;
}
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function columnRects(stage, cols) {
  const s = stage.getBoundingClientRect();
  return cols.map((c) => { const r = c.getBoundingClientRect();
    return rect((r.left - s.left) / s.width * 100, (r.top - s.top) / s.height * 100, (r.right - s.left) / s.width * 100, (r.bottom - s.top) / s.height * 100); });
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  if (ctx.mini) stage.classList.add('fx-mini');
  const el = buildDom(stage);
  paint(el, ctx.colors, ctx.mix);
  const easeIn = gsap.parseEase('power3.inOut'); const easeOut = gsap.parseEase('expo.inOut');
  const prog = el.bands.map(() => ({ p: 0 }));
  let speed = ctx.speed; let tl = null; let done = false; let phase = 'idle'; let targets = [];

  const bandRect = (i) => rect(0, i * 25, 100, (i + 1) * 25);
  const drawIn = (i) => { const r = bandRect(i); el.bands[i].style.clipPath = polygon(rect(100, r[0][1], 100, r[2][1]), r, prog[i].p, IN_DELAYS, easeIn); };
  const drawOut = (i) => { el.bands[i].style.clipPath = polygon(bandRect(i), targets[i], prog[i].p, OUT_DELAYS, easeOut); };
  const showNew = (on) => { el.old.style.visibility = on ? 'hidden' : 'visible'; el.nu.style.visibility = on ? 'visible' : 'hidden'; };
  const finalState = () => {
    showNew(true); el.bands.forEach((b) => { b.style.visibility = 'hidden'; });
    gsap.set(el.newCols, { opacity: 1 }); gsap.set(el.newCopy, { opacity: 1, y: 0 }); phase = 'done'; done = true;
  };

  const play = () => {
    if (tl) tl.kill();
    done = false;
    if (ctx.reduced) { finalState(); return; }
    const reset = () => {
      phase = 'old'; showNew(false); prog.forEach((o) => { o.p = 0; });
      el.bands.forEach((b, i) => { b.style.visibility = 'visible'; drawIn(i); });
      gsap.set(el.newCols, { opacity: 0 }); gsap.set(el.newCopy, { opacity: 0, y: 18 });
    };
    reset();
    tl = gsap.timeline({ onRepeat: reset, onUpdate: () => { ctx.frames.count++; }, onComplete: finalState, repeat: ctx.mini ? -1 : 0, repeatDelay: 1.2 });
    tl.add(() => { phase = 'cover'; }, HOLD);
    prog.forEach((o, i) => tl.to(o, { p: 1, duration: IN, ease: 'none', onUpdate: () => drawIn(i) }, HOLD + i * IN_STAGGER));
    const swap = HOLD + IN + 3 * IN_STAGGER + COVER;
    tl.add(() => { showNew(true); targets = columnRects(stage, el.newCols); prog.forEach((o) => { o.p = 0; }); phase = 'fold'; }, swap);
    prog.forEach((o, i) => tl.fromTo(o, { p: 0 }, { p: 1, duration: OUT, ease: 'none', immediateRender: false, onUpdate: () => drawOut(i) }, swap + 0.01 + i * OUT_STAGGER));
    const land = swap + OUT + 3 * OUT_STAGGER;
    tl.add(() => { gsap.set(el.newCols, { opacity: 1 }); el.bands.forEach((b) => { b.style.visibility = 'hidden'; }); }, land)
      .to(el.newCopy, { opacity: 1, y: 0, duration: 0.7, stagger: 0.05, ease: 'power3.out' }, land - 0.45);
    if (ctx.mini) tl.add(() => {}, land + 0.6);
    tl.timeScale(speed);
  };
  play();

  return {
    replay: play,
    setSpeed: (s) => { speed = s; if (tl) tl.timeScale(s); },
    setColors: (c) => paint(el, c, ctx.mix),
    state: () => ({ phase, done, running: !!(tl && tl.isActive()), progress: tl ? +tl.progress().toFixed(3) : 1,
      bands: prog.map((o) => +o.p.toFixed(2)), title: el.nu.style.visibility === 'visible' ? 'Orchard' : 'Harbour' }),
    destroy: () => { if (tl) tl.kill(); gsap.killTweensOf(el.newCopy); el.style.remove(); el.root.remove(); stage.classList.remove('fx-mini'); },
  };
}
