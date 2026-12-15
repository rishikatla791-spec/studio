/* fx/studio/effects/liquid-transition.js: a product page where the next product floods in like liquid, from
 * wherever you asked for it. Rebuilt from four live sites measured in references/motion-research/
 * motion-liquid-transition.md (Dialed, landonorris.com, Unseen, Studiogusto); section 7 is the recipe.
 *
 * What makes it liquid, in order of importance (section 6 of that file):
 *  1. the edge is aperiodic noise on a circle around the origin, long waves drifting 0.04 a second, and it fades out
 *     over the second half so the flood lands clean (Unseen, Dialed);
 *  2. the edge has a 5 px lip, a band of the next colour, a second layer 0.07 behind and a soft tail (Unseen);
 *  3. pixels move: the old scene is pushed ahead of the lip, the new one grows out of the origin;
 *  4. one object, stained in screen space as the front crosses it, then knocked by a spring (Dialed);
 *  5. the hand is the clock: the click point is the origin, a drag scrubs it, a flick churns it, a second click
 *     starts a second front (up to three), and the pointer leaves a wake (Lando's fluid numbers).
 *
 * Content on a real site (fx/studio/use.js): { brand, kind: 'can' | 'pouch', sample, products: [{ name, kicker,
 * note, price, colour? }] } with two or three products. Colours default to the look: spark, brand, and a third hue
 * in the widest gap between them. */

import { solve, resolve, reachTime, settleTime } from '../../motion/index.js';
import { createRenderer, MAX_FRONTS } from './liquid-transition/gl.js';
import { drawAtlas } from './liquid-transition/art.js';

const SAMPLE = {
  brand: 'Fizzwell', kind: 'can', sample: true,
  products: [
    { name: 'Original', kicker: 'Sparkling · 330 ml', note: 'Bright, dry, a little sharp. Best straight from the fridge.', price: '£2.40' },
    { name: 'Zest', kicker: 'Lime peel · 330 ml', note: 'Citrus peel and cold water, nothing sweet about it.', price: '£2.60' },
    { name: 'Dusk', kicker: 'Dark fruit · 330 ml', note: 'Blackcurrant up front, a slow dry finish.', price: '£2.80' },
  ],
};
const TAIL = 0.12;            /* soft tail behind the band, share of the stage height (Dialed 0.125, Unseen about 0.2) */
const LIP = 0.006;            /* the leading ramp, about 5 px at 900 high: 20 times sharper than the tail */
const BOW = 0.08;             /* meniscus bulge toward the middle of the stage (Lando 0.1) */
const SUCK = 0.12;            /* the next scene grows out of the origin by this much */
const DETAIL = 0.58;          /* fine noise as a share of the long wave */
const KNOCK = { duration: 0.45, bounce: 0.4 };   /* damping ratio 0.6: peaks 83 ms after the hit, 9% back */
const LIFT = 0.02; const SQUASH = 0.03;
const FLOAT = 0.012; const FLOAT_T = 4.5; const SWAY = (1 * Math.PI) / 180; const SWAY_T = 5.7;
const OUT = { duration: 0.3, bounce: 0 }; const OUT_STAGGER = 0.04; const IN_STAGGER = 0.06;
const DRAG_SPAN = 0.55; const COMMIT_P = 0.4; const COMMIT_V = 0.6; const SLOP = 10; const DRAG_TILT = (4 * Math.PI) / 180;
const WAKE_FORCE = 50; const WAKE_AMT = 0.012; const REDUCED_FADE = 0.2;
const TAU = Math.PI * 2;

const ease3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2);    /* power3.inOut */
function timeAt(p) {                                                              /* inverse of ease3, by halving */
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  let lo = 0; let hi = 1;
  for (let k = 0; k < 24; k += 1) { const mid = (lo + hi) / 2; if (ease3(mid) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
/* the peak of a spring released at rest with velocity 1, so a knock of N degrees is exactly N degrees */
const PEAK = (() => {
  const cfg = resolve(KNOCK); let best = 0;
  for (let t = 0; t < 1; t += 0.002) best = Math.max(best, Math.abs(solve(cfg, 0, 1, t).x));
  return best;
})();
const ms = (s) => Math.round(s * 1000);

export const meta = {
  id: 'liquid-transition',
  title: 'Liquid product switch',
  chapter: 'transitions',
  means: 'This is a different product from the same family: the new one floods in from where you asked for it, and the product itself feels the wave.',
  useFor: ['flavour or colourway switchers', 'a product hero with two to three variants', 'a campaign page with a few hero products'],
  notFor: ['tabs in an app', 'lists of many items', 'anything people switch quickly to compare numbers'],
  seenIn: [
    { site: 'Dialed', url: 'https://www.dialedcoffee.com', took: 'one object stained in screen space by the same mask; noise fades out over the second half; 0.125 soft edge' },
    { site: 'Unseen', url: 'https://unseen.co', took: 'a sharp lip and a soft tail; long noise drifting 0.04 a second; old pixels dragged by the edge; power4 build then a fast crossing' },
    { site: 'Lando Norris', url: 'https://landonorris.com', took: 'the pointer wake: dissipation 0.96, force = move per frame x 50 at 10% resolution; the meniscus bow' },
    { site: 'Studiogusto', url: 'https://www.studiogusto.com', took: 'the flood starts at the click point; two layers, one just behind the other' },
  ],
  look: { palette: 'ember-sand', type: 'poster' },
  input: ['tap', 'swipe', 'drag', 'keys', 'pointer'],
  stage: { height: 'clamp(600px, 86svh, 880px)' },
  styles: true,
  params: [
    { key: 'duration', label: 'Pace', min: 0.8, max: 1.8, step: 0.05, value: 1.15, unit: 's', hint: 'power3.inOut: a slow build, a fast crossing in the middle, a soft landing.' },
    { key: 'churn', label: 'Churn', min: 0.02, max: 0.1, step: 0.005, value: 0.06, hint: 'How far the edge wanders, as a share of the stage height. A fast swipe adds more.' },
    { key: 'band', label: 'Band', min: 0.02, max: 0.08, step: 0.005, value: 0.045, hint: 'Thickness of the leading band of pure product colour.' },
    { key: 'push', label: 'Push', min: 0, max: 0.06, step: 0.005, value: 0.03, hint: 'How far the old scene is shoved ahead of the lip.' },
    { key: 'knock', label: 'Knock', min: 0, max: 14, step: 1, value: 7, unit: '°', hint: 'How hard the wave hits the product. 0 keeps it still.' },
  ],
  variants: {
    calm: { duration: 1.5, churn: 0.035, band: 0.03, push: 0.015, knock: 4 },
    liquid: { duration: 1.15, churn: 0.06, band: 0.045, push: 0.03, knock: 7 },
    splash: { duration: 0.9, churn: 0.09, band: 0.065, push: 0.045, knock: 11 },
  },
  curve: () => ({ ...KNOCK }),
  anatomy: (p) => {
    const at = (share) => ms(timeAt(share) * p.duration);
    const hit = at(0.32);
    const copy = at(0.42);
    const knockMs = ms(settleTime(KNOCK));
    return [
      { part: 'front', label: `Front: ${p.duration} s power3.inOut from your click, lip, band ${p.band}, tail ${TAIL}`, from: 0, to90: at(0.9), to: ms(p.duration) },
      { part: 'object', label: `Product: stained as the front crosses it, then a ${p.knock}° knock (spring 0.45 s, bounce 0.4)`, from: hit, to90: hit + ms(reachTime(KNOCK, 0.9)), to: hit + knockMs },
      { part: 'copy', label: `Words: out 40 ms apart, in when the front reaches them, 60 ms apart`, from: 0, to90: copy + 380, to: copy + 740 },
      { part: 'nav', label: 'Arrows, dots, keys, swipe and tap all start a front from where they are' },
    ];
  },
  phone: 'The words sit above the product and the product shrinks to fit. A sideways swipe scrubs the flood with your thumb and commits past 40% or on a flick; vertical swipes still scroll the page. Resolution is capped at 1.5x and the wake runs at 6%.',
  reduced: 'The product, colour and words cross-fade in 200 ms. Nothing travels, warps, tilts or drifts, and every control still works.',
  cost: 'one WebGL2 canvas: 1 full-screen pass plus 1 small wake pass while the pointer moves, so 1 to 2 draw calls a frame; one 1536 x 1024 atlas; springs on the station clock',
};

/* ------------------------------------------------------------------ content and colour */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function normalise(content) {
  const c = content && Array.isArray(content.products) && content.products.length >= 2 ? content : SAMPLE;
  const products = c.products.slice(0, 3).map((p, i) => ({
    name: String(p.name || `Product ${i + 1}`), kicker: String(p.kicker || p.origin || `No. 0${i + 1}`),
    note: String(p.note || ''), price: String(p.price || ''), colour: p.colour || null,
  }));
  return { brand: String(c.brand || SAMPLE.brand), kind: c.kind === 'pouch' ? 'pouch' : 'can', sample: c.sample !== false, products };
}

function colourReader(root) {
  const probe = document.createElement('span');
  probe.hidden = true;
  root.append(probe);
  const c = document.createElement('canvas');
  c.width = 1; c.height = 1;
  const g = c.getContext('2d', { willReadFrequently: true });
  return {
    read(value) {
      probe.style.color = value;
      g.clearRect(0, 0, 1, 1);
      g.fillStyle = '#000';
      g.fillStyle = getComputedStyle(probe).color;
      g.fillRect(0, 0, 1, 1);
      const d = g.getImageData(0, 0, 1, 1).data;
      return [d[0] / 255, d[1] / 255, d[2] / 255];
    },
    done() { probe.remove(); },
  };
}
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mixRgb = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function toHsl([r, g, b]) {
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function fromHsl(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}
/* a third colour in the widest hue gap between the look's spark and brand, as saturated as the spark */
function thirdColour(spark, brand) {
  const [h1, s1, l1] = toHsl(spark); const [h2, s2] = toHsl(brand);
  let h3 = (h1 + 150) % 360;
  if (s2 > 0.25) {
    const a = Math.min(h1, h2); const b = Math.max(h1, h2);
    h3 = b - a > 180 ? (a + b) / 2 : ((b + (360 - (b - a)) / 2) % 360);
  }
  return fromHsl(h3, Math.min(0.62, Math.max(0.4, s1 * 0.8)), Math.min(0.48, Math.max(0.34, l1 * 0.8)));
}
function readLook(root, content) {
  const r = colourReader(root);
  const bg = r.read('var(--bg)'); const spark = r.read('var(--spark)'); const brand = r.read('var(--brand)');
  const roles = content.products.length === 2 ? [spark, brand] : [spark, thirdColour(spark, brand), brand];
  const cols = content.products.map((p, i) => (p.colour ? r.read(p.colour) : roles[i]));
  r.done();
  const dark = lum(bg) < 0.4;
  return {
    dark, cols,
    tints: cols.map((c) => mixRgb(bg, c, dark ? 0.26 : 0.18)),
    on: cols.map((c) => (lum(c) > 0.5 ? [0.08, 0.07, 0.07] : [1, 1, 1])),
  };
}
const flat3 = (list) => { const out = new Float32Array(9); list.slice(0, 3).forEach((v, i) => out.set(v, i * 3)); return out; };

/* ------------------------------------------------------------------ markup */
const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
function build(stage, content) {
  const root = document.createElement('div');
  root.className = 'lq';
  root.tabIndex = 0;
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', `${content.brand}: ${content.products.length} products. Use the arrow keys, the buttons or a sideways swipe to change product.`);
  const line = (k) => `<span class="lq-line"><span class="lq-in" data-k="${k}"></span></span>`;
  root.innerHTML = `
    <canvas class="lq-gl" data-part="front" aria-hidden="true"></canvas>
    <div class="lq-ui">
      <header class="lq-top"><span class="lq-brand">${esc(content.brand)}</span>${content.sample ? '<span class="lq-tag">Sample shop</span>' : ''}</header>
      <div class="lq-info" data-part="copy">
        <p class="lq-kicker">${line('kicker')}</p><h3 class="lq-name">${line('name')}</h3>
        <p class="lq-note">${line('note')}</p><p class="lq-buy">${line('price')}</p>
        <p class="lq-sr" aria-live="polite"></p>
      </div>
      <div class="lq-object" data-part="object" role="img"></div>
      <nav class="lq-nav" data-part="nav" aria-label="Products">
        <button type="button" class="lq-btn" data-d="-1" aria-label="Previous product">${ARROW('M15 5l-7 7 7 7')}</button>
        <button type="button" class="lq-btn" data-d="1" aria-label="Next product">${ARROW('M9 5l7 7-7 7')}</button>
        <span class="lq-count" aria-hidden="true"></span>
        <span class="lq-dots">${content.products.map((p, i) => `<button type="button" class="lq-dot" data-i="${i}" aria-label="Show ${esc(p.name)}"></button>`).join('')}</span>
      </nav>
    </div>`;
  stage.append(root);
  const q = (s) => root.querySelector(s);
  return {
    root, canvas: q('.lq-gl'), info: q('.lq-info'), object: q('.lq-object'), sr: q('.lq-sr'), count: q('.lq-count'),
    lines: [...root.querySelectorAll('.lq-in')], dots: [...root.querySelectorAll('.lq-dot')], buttons: [...root.querySelectorAll('.lq-btn')],
  };
}

function readFonts(root) {
  const cs = getComputedStyle(root);
  return { display: cs.getPropertyValue('--font-display').trim() || 'system-ui, sans-serif', mono: cs.getPropertyValue('--font-mono').trim() || 'ui-monospace, monospace' };
}
async function loadFonts(fonts) {
  if (!document.fonts) return;
  const loads = [document.fonts.load(`700 100px ${fonts.display}`), document.fonts.load(`600 24px ${fonts.mono}`)];
  await Promise.race([Promise.all(loads), new Promise((res) => { setTimeout(res, 1500); })]);
}

/* ------------------------------------------------------------------ the words: masked lines on springs */
function createCopy(el, content, ctx) {
  const { motion, clock } = ctx;
  const lines = el.lines.map((node) => ({
    node, key: node.dataset.k,
    spring: motion.createSpring(0, { clock, ...OUT, precision: 0.05, onUpdate: (v) => { node.style.transform = `translate3d(0, ${v.toFixed(2)}%, 0)`; } }),
  }));
  let timers = [];
  const cancel = () => { timers.forEach((c) => c()); timers = []; };
  const write = (i) => {
    const p = content.products[i];
    lines.forEach((l) => {
      if (l.key === 'price') l.node.innerHTML = `${esc(p.price)}${content.sample ? '<small>sample</small>' : ''}`;
      else l.node.textContent = p[l.key];
    });
    el.sr.textContent = `${p.name}${p.price ? `, ${p.price}` : ''}`;
  };
  return {
    write,
    /* lines leave now, the new words rise when the front reaches them */
    to(i, delay) {
      cancel();
      if (ctx.reduced) {
        write(i);
        el.info.style.opacity = '0';
        let t = 0;
        const off = clock.add((dt) => { t += dt; el.info.style.opacity = String(Math.min(1, t / REDUCED_FADE)); if (t >= REDUCED_FADE) off(); });
        timers.push(off);
        return;
      }
      lines.forEach((l, k) => timers.push(motion.wait(clock, k * OUT_STAGGER, () => l.spring.configure(OUT).to(-110))));
      const outDone = OUT.duration * 0.8 + OUT_STAGGER * (lines.length - 1);
      timers.push(motion.wait(clock, Math.max(delay, outDone), () => {
        write(i);
        lines.forEach((l, k) => {
          l.spring.set(110);
          timers.push(motion.wait(clock, k * IN_STAGGER, () => l.spring.configure({ duration: 0.5, bounce: 0 }).to(0)));
        });
      }));
    },
    destroy() { cancel(); lines.forEach((l) => l.spring.destroy()); },
  };
}

/* ------------------------------------------------------------------ mount */
export async function mount(stage, ctx) {
  const { motion, clock, signal } = ctx;
  let params = ctx.params;
  const content = normalise(ctx.content);
  const N = content.products.length;
  const el = build(stage, content);
  if (ctx.reduced) el.root.classList.add('is-reduced');
  const look = readLook(el.root, content);
  const fonts = readFonts(el.root);
  let renderer = null;
  try { renderer = createRenderer(el.canvas, { phone: ctx.phone }); } catch (err) { el.root.dataset.fallback = err.message; }
  const g2d = renderer ? null : el.canvas.getContext('2d');
  let atlas = null;
  const paintAtlas = () => {
    atlas = drawAtlas(content.products.map((p, i) => ({ ...p, col: look.cols[i], on: look.on[i] })), content.kind, fonts);
    if (renderer) renderer.setAtlas(atlas, N);
  };
  await loadFonts(fonts);
  paintAtlas();

  const S = { time: 0, base: 0, shown: 0, fronts: [], obj: [0.55, 0.1, 0.2, 0.8], copyAt: [0.25, 0.5], w: 1, h: 1, dragTilt: 0, lastPt: null };
  const copy = createCopy(el, content, ctx);
  const tilt = motion.createSpring(0, { clock, ...KNOCK, precision: 1e-4 });
  const aspect = () => S.w / S.h;
  const dist = (a, b) => Math.hypot((a[0] - b[0]) * aspect(), a[1] - b[1]);
  const toBox = (o, [x, y, w, h]) => [Math.min(Math.max(o[0], x), x + w), Math.min(Math.max(o[1], y), y + h)];
  const uvOf = (cx, cy) => { const r = el.root.getBoundingClientRect(); return [(cx - r.left) / S.w, 1 - (cy - r.top) / S.h]; };
  const centreOf = (node) => { const b = node.getBoundingClientRect(); return uvOf(b.left + b.width / 2, b.top + b.height / 2); };
  const objCentre = () => [S.obj[0] + S.obj[2] / 2, S.obj[1] + S.obj[3] * 0.45];
  const target = () => (S.fronts.length ? S.fronts[S.fronts.length - 1].to : S.base);

  function measure() {
    const r = el.root.getBoundingClientRect(); const o = el.object.getBoundingClientRect(); const c = el.info.getBoundingClientRect();
    S.w = r.width || 1; S.h = r.height || 1;
    S.obj = [(o.left - r.left) / S.w, 1 - (o.bottom - r.top) / S.h, o.width / S.w, o.height / S.h];
    S.copyAt = [((c.left + c.right) / 2 - r.left) / S.w, 1 - ((c.top + c.bottom) / 2 - r.top) / S.h];
    if (renderer) renderer.resize(S.w, S.h);
    else { el.canvas.width = Math.round(S.w); el.canvas.height = Math.round(S.h); }
    draw();
  }

  function setShown(i) {
    S.shown = i;
    el.count.textContent = `${String(i + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
    el.dots.forEach((d, k) => { d.classList.toggle('is-on', k === i); d.setAttribute('aria-current', String(k === i)); });
    el.object.setAttribute('aria-label', `${content.products[i].name}, ${content.kind === 'pouch' ? 'a coffee pouch' : 'a can'}`);
  }

  /* -------------------------------------------------------------- fronts */
  const reachFor = (o, churn) => {
    const far = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map((c) => dist(o, c)));
    return far + params.band + TAIL + 2 * params.churn * (1 + DETAIL) * churn + BOW;
  };
  function knock(f) {
    if (ctx.reduced || !params.knock) return;
    const dir = Math.sign(objCentre()[0] - f.ox) || 1;
    tilt.to(0, { velocity: tilt.velocity + (dir * params.knock * Math.PI) / 180 / PEAK });
  }
  function dropTimers(f) { f.timers.forEach((c) => c()); f.timers = []; if (f.release) f.release.destroy(); }
  function finish(f) {
    const idx = S.fronts.indexOf(f);
    if (idx < 0) return;
    S.base = f.to;
    S.fronts.splice(0, idx + 1).forEach(dropTimers);
  }
  function drop(f) {
    const idx = S.fronts.indexOf(f);
    if (idx < 0) return;
    S.fronts.splice(idx, 1);
    dropTimers(f);
    setShown(target());
  }
  function start(to, origin, { drag = false } = {}) {
    if (S.fronts.length >= MAX_FRONTS) finish(S.fronts[0]);
    const from = target();
    if (to === from) return null;
    const f = { ox: origin[0], oy: origin[1], p: 0, t: 0, churn: 1, from, to, reach: reachFor(origin, drag ? 1.6 : 1),
      dur: ctx.reduced ? REDUCED_FADE : params.duration, drag, timers: [], release: null };
    S.fronts.push(f);
    setShown(to);
    if (!drag) touches(f);
    ensureLoop();
    return f;
  }
  /* when the front's radius reaches the product and the words, they react (Dialed's choreography) */
  function touches(f) {
    const o = [f.ox, f.oy];
    const tHit = timeAt(dist(o, toBox(o, S.obj)) / f.reach) * f.dur;
    const tText = timeAt(dist(o, S.copyAt) / f.reach) * f.dur;
    f.timers.push(motion.wait(clock, tHit, () => knock(f)));
    copy.to(f.to, ctx.reduced ? 0 : tText);
  }
  const go = (dir, origin) => start((target() + dir + N) % N, origin);

  /* -------------------------------------------------------------- the frame */
  function draw() {
    if (!renderer) { draw2d(); return; }
    const frac = params.knock ? Math.min(1, Math.abs(tilt.value) / ((params.knock * Math.PI) / 180)) : 0;
    const idle = ctx.reduced ? 0 : 1;
    renderer.render({
      time: S.time, cols: flat3(look.cols), tints: flat3(look.tints), base: S.base,
      fronts: S.fronts.map((f) => ({ ox: f.ox, oy: f.oy, p: f.p, churn: f.churn, from: f.from, to: f.to, reach: f.reach })),
      band: params.band, tail: TAIL, lip: LIP, bow: BOW, wave: params.churn, detail: params.churn * DETAIL, push: params.push, suck: SUCK,
      obj: S.obj, tilt: tilt.value + S.dragTilt + idle * SWAY * Math.sin((TAU * S.time) / SWAY_T),
      lift: LIFT * frac + idle * FLOAT * 0.5 * (1 - Math.cos((TAU * S.time) / FLOAT_T)), squash: SQUASH * frac,
      flat: ctx.reduced, wakeAmt: WAKE_AMT, dark: look.dark,
    });
  }
  /* no WebGL2: the still version, painted with the 2D canvas */
  function draw2d() {
    if (!g2d || !atlas) return;
    const k = target(); const [r, g, b] = look.tints[k].map((v) => Math.round(v * 255));
    g2d.fillStyle = `rgb(${r} ${g} ${b})`;
    g2d.fillRect(0, 0, el.canvas.width, el.canvas.height);
    const [x, y, w, h] = S.obj;
    g2d.drawImage(atlas, k * 512, 0, 512, 1024, x * S.w, (1 - y - h) * S.h, w * S.w, h * S.h);
  }
  function wake() {
    if (!renderer || ctx.reduced) return;
    const loc = motion.pointer.local(el.root);
    const pt = [loc.x, 1 - loc.y];
    const force = loc.inside && S.lastPt ? [(pt[0] - S.lastPt[0]) * WAKE_FORCE, (pt[1] - S.lastPt[1]) * WAKE_FORCE] : [0, 0];
    S.lastPt = loc.inside ? pt : null;
    renderer.stepWake(pt, force, aspect());
  }
  function tick(dt) {
    S.time += dt;
    let done = null;
    S.fronts.forEach((f) => {
      if (f.drag) return;
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.p = ctx.reduced ? k : ease3(k);
      if (k >= 1) done = f;
    });
    if (done) finish(done);
    if (!S.fronts.some((f) => f.drag)) S.dragTilt *= 0.85;
    wake();
    draw();
    if (ctx.reduced && !S.fronts.length) stopLoop();
  }
  let loopOff = null;
  const ensureLoop = () => { if (!loopOff) loopOff = clock.add(tick); };
  const stopLoop = () => { if (loopOff) { loopOff(); loopOff = null; } };

  /* -------------------------------------------------------------- input */
  el.buttons.forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.d), centreOf(b)), { signal }));
  el.dots.forEach((d) => d.addEventListener('click', () => { const i = Number(d.dataset.i); if (i !== target()) start(i, centreOf(d)); }, { signal }));
  el.root.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    go(e.key === 'ArrowRight' ? 1 : -1, objCentre());
  }, { signal });

  /* tap: a front from the finger. Sideways drag: the front comes in from the edge you pull away from and follows
   * the finger 1:1; release commits past 40% or above 0.6 widths a second, on the release spring with your speed */
  let drag = null;
  const tracker = motion.createVelocityTracker();
  el.root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    drag = { x0: e.clientX, y0: e.clientY, id: e.pointerId, live: false, f: null, dir: 0 };
    tracker.reset();
    tracker.push(e.timeStamp, e.clientX, e.clientY);
  }, { signal });
  el.root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    tracker.push(e.timeStamp, e.clientX, e.clientY);
    const dx = e.clientX - drag.x0; const dy = e.clientY - drag.y0;
    if (!drag.live) {
      if (Math.abs(dy) > SLOP && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      if (Math.abs(dx) < SLOP) return;
      drag.live = true;
      drag.dir = dx < 0 ? 1 : -1;
      el.root.setPointerCapture(e.pointerId);
      drag.f = start((target() + drag.dir + N) % N, [dx < 0 ? 1 : 0, uvOf(e.clientX, e.clientY)[1]], { drag: true });
    }
    const f = drag.f;
    if (!f) return;
    const along = drag.dir === 1 ? -dx : dx;
    f.p = Math.min(1, Math.max(0, along / (DRAG_SPAN * S.w)));
    const speed = Math.abs(tracker.velocity(e.timeStamp).vx) / S.w;
    f.churn += (Math.min(1.6, Math.max(0.6, speed / 1.2)) - f.churn) * 0.3;
    S.dragTilt = -drag.dir * f.p * DRAG_TILT;
  }, { signal });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.live) { if (e.type === 'pointerup') go(1, uvOf(e.clientX, e.clientY)); return; }
    const f = d.f;
    if (!f) return;
    const vx = tracker.velocity(e.timeStamp).vx;
    const along = (d.dir === 1 ? -vx : vx) / S.w;
    const commit = along > COMMIT_V || (f.p > COMMIT_P && along > -COMMIT_V);
    f.release = motion.createSpring(f.p, {
      clock, preset: 'release', precision: 0.001,
      onUpdate: (v) => { f.p = Math.min(1, Math.max(0, v)); },
      onRest: () => { if (commit) finish(f); else drop(f); },
    });
    f.release.to(commit ? 1 : 0, { velocity: (along * S.w) / (DRAG_SPAN * S.w) });
    if (commit) { knock(f); copy.to(f.to, 0); }
  };
  el.root.addEventListener('pointerup', release, { signal });
  el.root.addEventListener('pointercancel', release, { signal });

  /* -------------------------------------------------------------- start */
  const ro = new ResizeObserver(measure);
  ro.observe(el.root);
  ro.observe(el.info);
  copy.write(0);
  setShown(0);
  measure();
  if (document.fonts) document.fonts.ready.then(() => { if (!signal.aborted) { paintAtlas(); measure(); } });
  if (!ctx.reduced) ensureLoop();

  return {
    update(next) { params = next; },
    replay() { go(1, centreOf(el.buttons[1])); },
    /* two fronts from two points, 400 ms apart: the second starts at once and the first keeps going */
    interrupt() {
      go(1, [0.12, 0.62]);
      const later = motion.wait(clock, 0.4, () => go(1, [0.9, 0.22]));
      if (S.fronts.length) S.fronts[S.fronts.length - 1].timers.push(later);
    },
    state: () => ({ base: S.base, shown: S.shown, fronts: S.fronts.map((f) => +f.p.toFixed(3)), tilt: +((tilt.value * 180) / Math.PI).toFixed(2),
      draws: renderer ? renderer.draws.count : 0, webgl: !!renderer, obj: S.obj.map((v) => +v.toFixed(3)) }),
    destroy() {
      stopLoop();
      S.fronts.forEach(dropTimers);
      copy.destroy();
      tilt.destroy();
      ro.disconnect();
      if (renderer) renderer.destroy();
    },
  };
}

/* ------------------------------------------------------------------ what Copy gives */
export function code(p) {
  return {
    js: `// One WebGL2 pass draws the stage: both scenes (tint, pool, the product from an atlas) and the liquid front.
// The front: a radial edge from where the person clicked, bent by noise sampled ON A CIRCLE (no seam, no repeat).
const front = { origin: clickUv, progress: 0 };          // up to three at once: a click mid-flood starts another
const reach = farthestCorner(origin) + ${p.band} + ${TAIL} + 2 * ${p.churn} * ${(1 + DETAIL).toFixed(2)} + ${BOW};

// progress: power3.inOut over ${p.duration} s (slow build, fast crossing)
const ease3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2);
clock.add((dt) => { f.t += dt; f.progress = ease3(Math.min(1, f.t / ${p.duration})); });

// The product reacts when the front reaches it: invert the ease to find the moment.
const tHit = invert(ease3, distance(origin, nearestPointOf(productBox)) / reach) * ${p.duration};
wait(clock, tHit, () => tilt.to(0, { velocity: tilt.velocity + dir * ${p.knock} * Math.PI / 180 / PEAK }));
// tilt = createSpring(0, { duration: 0.45, bounce: 0.4 })  -> peaks 83 ms after the hit, comes back 9%

/* GLSL, per pixel (q in stage-height units):
  vec2 dir = normalize(q - o);  float d = length(q - o);
  float on = smoothstep(0., .08, p) * (1. - smoothstep(.55, 1., p));        // calm at both ends, lands clean
  float wave = .72 * noise(dir * 1.6 + vec2(time * .04, seed)) + .28 * noise(dir * 3.3 - time * .03);
  float t = p * reach + (wave * ${p.churn} + noise(q * 6.) * ${(p.churn * DETAIL).toFixed(3)}) * on - d;   // > 0 is liquid
  float tb = edge at (p - .07) / .93;                                     // the second layer, just behind
  vec3 old = scene(from, q - dir * ${p.push} * smoothstep(-.09, 0., t) * (1. - smoothstep(0., ${p.band}, t)));  // bow wave
  vec3 nw  = scene(to, o + (q - o) * (1. + ${SUCK} * (1. - smoothstep(${p.band}, ${p.band + TAIL}, tb))));      // grows out
  vec3 liquid = mix(lighter(colour[to]), mix(colour[to], nw, smoothstep(${p.band}, ${(p.band + TAIL).toFixed(3)}, tb)), smoothstep(0., ${LIP}, tb));
  colour = mix(old * (1. - .1 * smoothstep(-.05, 0., t)), liquid + lipHighlight, smoothstep(0., ${LIP}, t));
*/

// Drag scrubs it: progress = pull / (0.55 x width); release commits past 0.4 or above 0.6 widths a second,
// on createSpring(progress, { preset: 'release' }) carrying the finger's speed.
// Wake: a 10% velocity field, dissipation 0.96, force = pointer move per frame x 50, ripples the resting scene.`,
    css: `.product-stage { position: relative; touch-action: pan-y; }        /* vertical swipes still scroll the page */
.product-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.product-box { aspect-ratio: 1 / 2; height: 100%; }                 /* the shader draws the product into this box */
.line { display: block; overflow: hidden; }                         /* words rise inside masks, 60 ms apart */

@media (prefers-reduced-motion: reduce) {
  /* no travelling front: product, colour and words cross-fade in 200 ms; every control still works */
}`,
  };
}
