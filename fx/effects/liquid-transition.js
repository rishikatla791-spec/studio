/* fx/effects/liquid-transition.js: a product page where switching products floods the stage with a diagonal liquid wave
 * (reel 1, #3: "For switching products").
 * Technique: an SVG layer under the content. The wave is a path whose leading edge is a run of points along a diagonal,
 * displaced by two travelling sines (the wobble), rebuilt each frame while GSAP tweens its position. A strong band in the
 * next product's colour leads; the next page tint follows as a clip-path with the same wobbling edge. The can slides and turns. */

const PRODUCTS = [
  { name: 'Original', note: 'Bright, dry, a little sharp.', price: '£2.40', hue: 0, light: 0 },
  { name: 'Zest', note: 'Citrus peel and cold water.', price: '£2.60', hue: 30, light: 0.08 },
  { name: 'Dusk', note: 'Dark fruit, slow finish.', price: '£2.80', hue: -34, light: -0.12 },
];
const ANGLE = 24 * Math.PI / 180;    /* travel direction: right and a touch down, so the edge leans like "/" */
const EDGE_POINTS = 28;
const WOBBLE = 0.045;                /* edge amplitude as a share of the diagonal */
const LAG = 0.24;                    /* the tint trails the strong band by this share of the diagonal */
const STRIPE = 0.085;                /* half width of the resting stripe behind the can */
const WAVE = 1.25;                   /* s at 1x */
const MINI_EVERY = 2.4;              /* s between auto switches on a card */
const SWIPE = 40;                    /* px */

const css = `
.fxlq-root { position: absolute; inset: 0; overflow: hidden; touch-action: pan-y; outline: none; font-family: var(--font-text, 'Plus Jakarta Sans', system-ui, sans-serif); }
.fxlq-bg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxlq-ui { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: auto 1fr auto; padding: 4cqh 5cqw; gap: 2cqh 4cqw; }
.fxlq-brand { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; font: 600 clamp(12px, 1.8cqw, 20px)/1 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.01em; }
.fxlq-brand small { font: 500 clamp(10px, 1.1cqw, 13px)/1 var(--font-mono, 'Geist Mono', monospace); color: var(--fx-muted); letter-spacing: .06em; text-transform: uppercase; }
.fxlq-info { align-self: center; display: grid; gap: 1.6cqh; max-width: 34ch; }
.fxlq-no { font: 500 clamp(10px, 1.2cqw, 14px)/1 var(--font-mono, 'Geist Mono', monospace); color: var(--fx-muted); letter-spacing: .08em; }
.fxlq-name { margin: 0; font: 600 clamp(26px, 8cqw, 112px)/.92 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.045em; }
.fxlq-note { margin: 0; font-size: clamp(12px, 1.5cqw, 18px); line-height: 1.45; color: var(--fx-ink); opacity: .78; }
.fxlq-price { font: 600 clamp(16px, 2.6cqw, 32px)/1 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); }
.fxlq-price small { margin-left: .5em; font: 500 clamp(10px, 1.1cqw, 13px)/1 var(--font-mono, 'Geist Mono', monospace); color: var(--fx-muted); }
.fxlq-cans { position: relative; grid-row: 2; grid-column: 2; align-self: stretch; }
.fxlq-can { position: absolute; inset: 0; margin: auto; height: 96%; max-height: 64cqw; width: auto; max-width: 100%; filter: drop-shadow(0 2.4cqh 2.6cqh rgb(0 0 0 / .22)); }
.fxlq-nav { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; }
.fxlq-btn { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; background: var(--fx-ink); color: var(--fx-bg); cursor: pointer; transition: transform .15s; }
.fxlq-btn:hover { transform: scale(1.06); }
.fxlq-btn svg { width: 18px; height: 18px; }
.fxlq-count, .fxlq-brand small { padding: 6px 10px; border-radius: 99px; background: color-mix(in srgb, var(--fx-bg) 86%, transparent); color: var(--fx-ink); }
.fxlq-count { margin-left: 6px; font: 500 clamp(11px, 1.2cqw, 14px)/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .06em; }
@container (max-aspect-ratio: 1/1) {
  .fxlq-ui { grid-template-columns: 1fr; grid-template-rows: auto auto 1fr auto; padding: 5cqw; }
  .fxlq-info { align-self: start; } .fxlq-cans { grid-row: 3; grid-column: 1; }
  .fxlq-can { max-height: 80cqw; } .fxlq-name { font-size: clamp(26px, 13cqw, 80px); }
}
@container (max-height: 260px) { .fxlq-note { display: none; } }
.fx-mini .fxlq-nav, .fx-mini .fxlq-note, .fx-mini .fxlq-brand small { display: none; }
`;

/* ------------------------------------------------------------------ colour */
function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16 & 255) / 255; const g = (n >> 8 & 255) / 255; const b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs((h / 60) % 2 - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}
function productColours(c, mix, contrast) {
  const [h, s, l] = hexToHsl(c.accent);
  return PRODUCTS.map((p) => {
    const col = hslToHex((h + p.hue + 360) % 360, Math.min(0.82, Math.max(s, 0.35)), Math.min(0.72, Math.max(0.3, l + p.light)));
    return { col, tint: mix(c.bg, col, c.dark ? 0.24 : 0.2), on: contrast(col, '#FFFFFF') >= contrast(col, '#111111') ? '#FFFFFF' : '#111111' };
  });
}

/* ------------------------------------------------------------------ the can: drawn, not a photo */
function canSvg(p, i, uid) {
  return `<svg class="fxlq-can" viewBox="0 0 120 270" aria-hidden="true" data-i="${i}">
  <defs><linearGradient id="fxlq-sh${uid}-${i}" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".22" stop-color="#fff" stop-opacity=".22"/>
  <stop offset=".34" stop-color="#fff" stop-opacity="0"/><stop offset=".78" stop-color="#000" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient></defs>
  <path d="M18 22 Q18 12 30 10 L90 10 Q102 12 102 22 L108 34 L108 238 L102 252 Q100 260 88 260 L32 260 Q20 260 18 252 L12 238 L12 34 Z" class="fxlq-body"/>
  <rect x="12" y="34" width="96" height="204" fill="url(#fxlq-sh${uid}-${i})"/>
  <ellipse cx="60" cy="14" rx="40" ry="5" fill="#fff" fill-opacity=".45"/>
  <path d="M12 34 L108 34 M12 238 L108 238" stroke="#000" stroke-opacity=".18" stroke-width="1.5"/>
  <text x="74" y="140" transform="rotate(-90 74 140)" text-anchor="middle" class="fxlq-word">${p.name.toLowerCase()}</text>
  <circle cx="40" cy="214" r="9" fill="none" class="fxlq-ring" stroke-width="2"/>
  <text x="40" y="65" text-anchor="middle" class="fxlq-small">0${i + 1}</text></svg>`;
}
function paintCans(cans, cols) {
  cans.forEach((svg, i) => {
    svg.querySelector('.fxlq-body').setAttribute('fill', cols[i].col);
    svg.querySelectorAll('.fxlq-word, .fxlq-small').forEach((t) => t.setAttribute('fill', cols[i].on));
    svg.querySelector('.fxlq-ring').setAttribute('stroke', cols[i].on);
    svg.querySelector('.fxlq-word').setAttribute('style', 'font: 700 34px var(--font-display, sans-serif); letter-spacing: -1px');
    svg.querySelector('.fxlq-small').setAttribute('style', 'font: 600 11px var(--font-mono, monospace)');
  });
}

/* ------------------------------------------------------------------ the wave geometry */
function edgePath(g, s, wob, phase, behind = true) {
  const { cx, cy, D } = g; const ux = Math.cos(ANGLE); const uy = Math.sin(ANGLE); const vx = -uy; const vy = ux;
  const pts = [];
  for (let k = 0; k <= EDGE_POINTS; k++) {
    const t = -D / 2 + (D * k) / EDGE_POINTS;
    const w = wob * D * (0.62 * Math.sin(t / D * 9 + phase) + 0.38 * Math.sin(t / D * 17 - phase * 1.4));
    pts.push([cx + ux * (s + w) + vx * t, cy + uy * (s + w) + vy * t]);
  }
  const far = behind ? -D : D;
  let d = `M${(cx + ux * far - vx * D / 2).toFixed(1)} ${(cy + uy * far - vy * D / 2).toFixed(1)} L${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let k = 1; k < pts.length - 1; k++) {
    const mx = (pts[k][0] + pts[k + 1][0]) / 2; const my = (pts[k][1] + pts[k + 1][1]) / 2;
    d += ` Q${pts[k][0].toFixed(1)} ${pts[k][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L${last[0].toFixed(1)} ${last[1].toFixed(1)} L${(cx + ux * far + vx * D / 2).toFixed(1)} ${(cy + uy * far + vy * D / 2).toFixed(1)} Z`;
}
/* a resting stripe: the region between two calm wavy edges, centred on the can */
function stripePath(g, sMid, phase) {
  const a = edgePath(g, sMid + STRIPE * g.D, WOBBLE * 0.35, phase, true);
  const b = edgePath(g, sMid - STRIPE * g.D, WOBBLE * 0.35, phase + 1.7, true);
  return { a, b };
}

let uidSeq = 0;
function buildDom(stage, ctx) {
  const uid = ++uidSeq;
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxlq-root';
  if (!ctx.mini) { root.tabIndex = 0; root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Product switcher. Use the left and right arrow keys to change product.'); }
  const arrow = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  root.innerHTML = `<svg class="fxlq-bg" aria-hidden="true"><defs><clipPath id="fxlq-clipB${uid}"><path class="fxlq-edgeB"/></clipPath>
      <mask id="fxlq-mA${uid}"><rect width="100%" height="100%" fill="#fff"/><path class="fxlq-stripeCutA" fill="#000"/></mask>
      <mask id="fxlq-mB${uid}"><rect width="100%" height="100%" fill="#fff"/><path class="fxlq-stripeCutB" fill="#000"/></mask></defs>
    <rect class="fxlq-curTint" width="100%" height="100%"/><path class="fxlq-curStripe" mask="url(#fxlq-mA${uid})"/>
    <path class="fxlq-waveA"/>
    <g clip-path="url(#fxlq-clipB${uid})"><rect class="fxlq-nextTint" width="100%" height="100%"/><path class="fxlq-nextStripe" mask="url(#fxlq-mB${uid})"/></g></svg>
    <div class="fxlq-ui"><div class="fxlq-brand"><span>Fizzwell</span><small>Sample shop</small></div>
      <div class="fxlq-info" aria-live="polite"><span class="fxlq-no"></span><h3 class="fxlq-name"></h3><p class="fxlq-note"></p>
        <span class="fxlq-price"></span></div>
      <div class="fxlq-cans">${PRODUCTS.map((p, i) => canSvg(p, i, uid)).join('')}</div>
      <div class="fxlq-nav"><button type="button" class="fxlq-btn" data-d="-1" aria-label="Previous product">${arrow('M15 5l-7 7 7 7')}</button>
        <button type="button" class="fxlq-btn" data-d="1" aria-label="Next product">${arrow('M9 5l7 7-7 7')}</button><span class="fxlq-count"></span></div></div>`;
  stage.append(style, root);
  const q = (s) => root.querySelector(s);
  return { style, root, svg: q('.fxlq-bg'), q, cans: [...root.querySelectorAll('.fxlq-can')], text: [q('.fxlq-no'), q('.fxlq-name'), q('.fxlq-note'), q('.fxlq-price')] };
}

function writeText(el, i) {
  const p = PRODUCTS[i];
  el.text[0].textContent = `No. 0${i + 1} / sparkling`;
  el.text[1].textContent = p.name;
  el.text[2].textContent = p.note;
  el.text[3].innerHTML = `${p.price}<small>(sample)</small>`;
  el.q('.fxlq-count').textContent = `0${i + 1} / 0${PRODUCTS.length}`;
}

/* the SVG backdrop: resting tint and stripe, plus the travelling wave */
function createBackdrop(stage, el) {
  let g = { cx: 0, cy: 0, D: 1, sCan: 0 };
  const setD = (sel, d) => el.q(sel).setAttribute('d', d);
  const fill = (sel, c) => el.q(sel).setAttribute('fill', c);
  return {
    geom(can) {
      const r = stage.getBoundingClientRect(); const w = r.width || 1; const h = r.height || 1;
      el.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const c = can.getBoundingClientRect();
      const dx = c.left + c.width / 2 - r.left - w / 2; const dy = c.top + c.height / 2 - r.top - h / 2;
      g = { cx: w / 2, cy: h / 2, D: Math.hypot(w, h), sCan: dx * Math.cos(ANGLE) + dy * Math.sin(ANGLE) };
    },
    rest(col) {
      const st = stripePath(g, g.sCan, 0.6);
      setD('.fxlq-curStripe', st.a); setD('.fxlq-stripeCutA', st.b); setD('.fxlq-edgeB', ''); setD('.fxlq-waveA', '');
      fill('.fxlq-curTint', col.tint); fill('.fxlq-curStripe', col.col);
    },
    wave(p, phase, col) {
      const { D } = g; const reach = D / 2 + WOBBLE * D * 2;
      const sA = -reach + p * (2 * reach + LAG * D); const sB = sA - LAG * D;
      const wob = WOBBLE * Math.sin(Math.PI * Math.min(1, p * 1.1));      /* calm at rest, liquid mid-flight */
      setD('.fxlq-waveA', p >= 1 ? '' : edgePath(g, sA, wob, phase));
      setD('.fxlq-edgeB', edgePath(g, Math.min(sB, reach + D), wob * 0.8, phase + 2.1));
      const st = stripePath(g, g.sCan, 0.6);
      setD('.fxlq-nextStripe', st.a); setD('.fxlq-stripeCutB', st.b);
      fill('.fxlq-waveA', col.col); fill('.fxlq-nextTint', col.tint); fill('.fxlq-nextStripe', col.col);
    },
  };
}

/* arrows, keyboard and swipe all call go(direction); returns the unbind */
function bindInput(root, go) {
  let downX = null;
  const onKey = (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); } };
  const onClick = (e) => { const b = e.target.closest('.fxlq-btn'); if (b) go(Number(b.dataset.d)); };
  const onDown = (e) => { downX = e.target.closest('button') ? null : e.clientX; if (downX !== null) root.setPointerCapture(e.pointerId); };
  const onUp = (e) => { if (downX === null) return; const dx = e.clientX - downX; downX = null; if (Math.abs(dx) > SWIPE) go(dx < 0 ? 1 : -1); };
  const pairs = [['keydown', onKey], ['click', onClick], ['pointerdown', onDown], ['pointerup', onUp]];
  pairs.forEach(([t, f]) => root.addEventListener(t, f));
  return () => pairs.forEach(([t, f]) => root.removeEventListener(t, f));
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  if (ctx.mini) stage.classList.add('fx-mini');
  const el = buildDom(stage, ctx);
  const bd = createBackdrop(stage, el);
  let cols = productColours(ctx.colors, ctx.mix, ctx.contrast);
  let speed = ctx.speed; let cur = 0; let next = 0; let tl = null; let timer = 0; let switches = 0;
  const wave = { p: 1, phase: 0 };

  const drawWave = () => bd.wave(wave.p, wave.phase, cols[next]);
  const settle = () => { cur = next; wave.p = 1; bd.rest(cols[cur]); };
  const showOnly = (i) => el.cans.forEach((c, k) => gsap.set(c, { autoAlpha: k === i ? 1 : 0, xPercent: 0, yPercent: 0, rotation: 0 }));
  const go = (dir) => {
    if (tl) tl.progress(1);
    next = (cur + dir + PRODUCTS.length) % PRODUCTS.length; switches++;
    if (ctx.reduced) { writeText(el, next); showOnly(next); settle(); return; }
    tl = buildSwitch(gsap, { el, dir, from: cur, to: next, wave, drawWave, settle, ctx });
    tl.timeScale(speed);
  };
  const unbind = bindInput(el.root, go);
  const ro = new ResizeObserver(() => { bd.geom(el.cans[cur]); if (wave.p >= 1) bd.rest(cols[cur]); }); ro.observe(stage);
  const autoplay = () => { clearInterval(timer); if (ctx.mini && !ctx.reduced) timer = setInterval(() => go(1), (MINI_EVERY / speed) * 1000); };

  const start = () => {
    if (tl) tl.kill();
    cur = 0; next = 0; switches = 0; writeText(el, 0); showOnly(0); bd.geom(el.cans[0]); settle();
    if (!ctx.reduced && !ctx.mini) {
      gsap.fromTo(el.cans[0], { yPercent: 18, rotation: 14, autoAlpha: 0 }, { yPercent: 0, rotation: 0, autoAlpha: 1, duration: 0.9, ease: 'back.out(1.4)' });
    }
    autoplay();
  };
  paintCans(el.cans, cols); start();

  return {
    replay: start,
    go,
    setSpeed: (s) => { speed = s; if (tl) tl.timeScale(s); if (timer) autoplay(); },
    setColors: (c) => { cols = productColours(c, ctx.mix, ctx.contrast); paintCans(el.cans, cols); if (wave.p >= 1) bd.rest(cols[cur]); else drawWave(); },
    state: () => ({ product: cur, name: PRODUCTS[cur].name, colour: cols[cur].col, wave: +wave.p.toFixed(3), switches,
      running: !!(tl && tl.isActive()), done: !(tl && tl.isActive()) }),
    destroy: () => { if (tl) tl.kill(); clearInterval(timer); ro.disconnect(); unbind(); gsap.killTweensOf(el.cans); gsap.killTweensOf(el.text);
      el.style.remove(); el.root.remove(); stage.classList.remove('fx-mini'); },
  };
}

/* the switch timeline: wave across, old can out, text swap, new can in */
function buildSwitch(gsap, { el, dir, from, to, wave, drawWave, settle, ctx }) {
  const out = el.cans[from]; const inn = el.cans[to];
  wave.p = 0; wave.phase = 0;
  const tl = gsap.timeline({ onUpdate: () => { ctx.frames.count++; }, onComplete: settle });
  tl.to(wave, { p: 1, phase: 5, duration: WAVE, ease: 'power2.inOut', onUpdate: drawWave }, 0)
    .to(out, { xPercent: -70 * dir, yPercent: -12, rotation: -24 * dir, autoAlpha: 0, duration: 0.5, ease: 'power3.in' }, 0)
    .to(el.text, { y: -18, autoAlpha: 0, duration: 0.28, ease: 'power2.in', stagger: 0.03 }, 0)
    .add(() => writeText(el, to), 0.42)
    .fromTo(inn, { xPercent: 80 * dir, yPercent: 14, rotation: 26 * dir, autoAlpha: 0 },
      { xPercent: 0, yPercent: 0, rotation: 0, autoAlpha: 1, duration: 0.85, ease: 'back.out(1.5)' }, 0.42)
    .fromTo(el.text, { y: 22, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, ease: 'power3.out', stagger: 0.05, immediateRender: false }, 0.48);
  return tl;
}
