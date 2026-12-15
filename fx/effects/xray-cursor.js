/* fx/effects/xray-cursor.js: an x-ray lens over a portrait (reel 2, #2: landonorris.com).
 * A soft round lens follows the pointer with a short lerp and shows a hidden layer under it, aligned to the same
 * portrait: a posterised duotone of the photo in the accent, wearing a drawn racing helmet with a mirrored visor.
 * A faint ghost helmet sits around the head on the plain layer. Touch: drag. Keyboard: the X-ray toggle. */

const PHOTO = 'photos/16-men-knit-polo.webp';
const PHOTO_SIZE = { w: 941, h: 1672 };
const VIEW = { x: 130, y: -90, w: 600, h: 610 };      /* the crop of the photo, in photo pixels */
const HEAD = { x: 432, y: 128 };                      /* where the lens rests and grows from */
const LENS_FRAC = 0.2;                               /* lens radius as a share of the frame width */
const TRAIL_SCALE = 0.62;                             /* the trailing lobe that makes the lens a little irregular */
const FOLLOW_MS = 70;                                 /* time constants of the lerps at 1x */
const TRAIL_MS = 150;
const GROW_MS = 120;
const SHRINK_MS = 85;
const FULL_MS = 260;
const SETTLE_PX = 0.25;
const INTRO_MS = 2400;
const MINI_LOOP_MS = 5200;
const POSTER_LEVELS = [0.22, 0.5, 0.8];               /* luminance quantiles that split the four tones */
let uid = 0;

const css = `
.fxxr-wrap { position: absolute; inset: 0; background: var(--xr-ground); color: var(--xr-text); overflow: hidden; }
.fxxr-frame { position: absolute; left: 50%; bottom: 0; height: min(94cqh, calc(100cqw * ${VIEW.h / VIEW.w})); aspect-ratio: ${VIEW.w} / ${VIEW.h}; transform: translateX(-50%); touch-action: none; cursor: crosshair; }
.fxxr-frame svg, .fxxr-frame canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxxr-hidden { position: absolute; inset: 0; visibility: hidden; pointer-events: none;
  -webkit-mask-image: radial-gradient(circle var(--r1) at var(--x1) var(--y1), #000 70%, transparent 100%), radial-gradient(circle var(--r2) at var(--x2) var(--y2), #000 64%, transparent 100%);
  mask-image: radial-gradient(circle var(--r1) at var(--x1) var(--y1), #000 70%, transparent 100%), radial-gradient(circle var(--r2) at var(--x2) var(--y2), #000 64%, transparent 100%); }
.fxxr-hidden.is-on { visibility: visible; }
.fxxr-tag { position: absolute; top: 4cqmin; left: 4cqmin; margin: 0; font: 500 clamp(10px, 1.5cqw, 13px)/1.4 var(--font-mono, ui-monospace, monospace); letter-spacing: .08em; text-transform: uppercase; color: var(--xr-muted); }
.fxxr-tag b { display: block; font: 600 clamp(15px, 3cqw, 30px)/1 var(--font-display, system-ui); letter-spacing: -.02em; text-transform: none; color: var(--xr-text); margin-bottom: .4em; }
.fxxr-toggle { position: absolute; top: 3cqmin; right: 3cqmin; min-height: 44px; min-width: 44px; padding: 0 16px; display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 999px; background: var(--xr-text); color: var(--xr-ground); font: 500 13px/1 var(--font-mono, ui-monospace, monospace); cursor: pointer; }
.fxxr-toggle i { width: 10px; height: 10px; border-radius: 50%; box-shadow: inset 0 0 0 2px currentColor; }
.fxxr-toggle[aria-pressed="true"] { background: var(--fx-accent); color: var(--fx-on-accent); box-shadow: 0 0 0 1.5px var(--xr-text); }
.fxxr-toggle[aria-pressed="true"] i { background: currentColor; }
.fxxr-fail { pointer-events: none; position: absolute; inset: auto 0 45% 0; text-align: center; font: 500 13px/1.4 var(--font-mono, monospace); color: var(--xr-muted); }
.fx-mini .fxxr-tag, .fx-mini .fxxr-toggle { display: none; }
.fx-mini .fxxr-frame { height: 100cqh; }
@container (max-width: 420px) { .fxxr-tag b { font-size: 15px; } }
`;

/* ------------------------------------------------------------------ colour */
function tones(c, mix) {
  const ground = c.dark ? mix(c.bg, '#FFFFFF', 0.9) : c.bg;
  const text = c.dark ? c.bg : c.ink;
  return {
    ground, text,
    muted: mix(ground, text, 0.62),
    ghost: mix(ground, text, 0.3),
    deep: mix(c.accent, '#0B0B12', 0.8),
    mid: mix(c.accent, '#0B0B12', 0.42),
    acc: c.accent,
    light: mix(c.accent, '#FFFFFF', 0.58),
  };
}
const hexRgb = (h) => { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

function paintVars(el, t) {
  Object.entries(t).forEach(([k, v]) => el.style.setProperty(`--xr-${k}`, v));
}

/* ------------------------------------------------------------------ the helmet, drawn in photo pixels */
const SHELL = 'M350 264C325 242 313 202 313 146C313 54 364-6 432-8C500-6 551 54 551 146C551 202 539 242 514 264C486 280 378 280 350 264Z';
const VISOR = 'M316 100C380 84 484 84 548 100L545 160C490 176 374 176 319 160Z';

/* a closed wobbly ring, for the swirl pattern on the shell */
function ring(cx, cy, r, wob, seed) {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rr = r * (1 + wob * Math.sin(a * 3 + seed) + wob * 0.6 * Math.sin(a * 5 + seed * 2.1));
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
}

function swirls() {
  const spots = [[376, 36, 40, 1.2], [490, 40, 38, 2.7], [432, 216, 44, 0.4], [334, 206, 32, 4.1], [532, 212, 32, 5.3], [436, 2, 22, 3.3]];
  return spots.map(([x, y, r, s]) => [1, 0.62, 0.28].map((k) => `<path d="${ring(x, y, r * k, 0.16, s)}"/>`).join('')).join('');
}

function helmetSvg(id) {
  const streaks = [[352, 96, 22, 32], [384, 94, 8, 30], [470, 93, 16, 30], [498, 94, 6, 28]]
    .map(([x, y, w, s]) => `<path d="M${x} ${y}L${x + w} ${y}L${x + w - s} 176L${x - s} 176Z"/>`).join('');
  return `<svg viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" aria-hidden="true">
    <defs>
      <clipPath id="xs${id}"><path d="${SHELL}"/></clipPath>
      <clipPath id="xv${id}"><path d="${VISOR}"/></clipPath>
      <linearGradient id="xg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--xr-deep)"/><stop offset=".42" stop-color="var(--xr-mid)"/><stop offset=".5" stop-color="var(--xr-light)"/><stop offset=".58" stop-color="var(--xr-mid)"/><stop offset="1" stop-color="var(--xr-deep)"/></linearGradient>
      <radialGradient id="xh${id}" cx=".36" cy=".2" r=".6"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
    </defs>
    <path d="${SHELL}" fill="var(--xr-acc)"/>
    <g clip-path="url(#xs${id})" fill="none" stroke="var(--xr-deep)" stroke-width="7">${swirls()}</g>
    <path d="M432-8V88" stroke="var(--xr-light)" stroke-width="12" stroke-linecap="round" clip-path="url(#xs${id})"/>
    <path d="${SHELL}" fill="url(#xh${id})"/>
    <path d="${VISOR}" fill="url(#xg${id})" stroke="var(--xr-deep)" stroke-width="4"/>
    <g clip-path="url(#xv${id})" fill="#FFFFFF" opacity=".78">${streaks}</g>
    <path d="M326 108C384 94 482 94 540 108" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="2" fill="none"/>
    <path d="M404 236H460M410 248H454M416 260H448" stroke="var(--xr-deep)" stroke-width="5" stroke-linecap="round"/>
    <path d="${SHELL}" fill="none" stroke="var(--xr-deep)" stroke-width="4"/>
  </svg>`;
}

function baseSvg(href, id) {
  return `<svg viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" aria-hidden="true">
    <defs><radialGradient id="xb${id}" cx=".4" cy=".25" r=".7"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".7"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".12"/></radialGradient></defs>
    <g transform="translate(432 128) scale(1.05) translate(-432 -128)">
      <path d="${SHELL}" fill="url(#xb${id})" stroke="var(--xr-ghost)" stroke-width="1.4" stroke-opacity=".6"/>
      <path d="M318 100C380 84 484 84 546 100" fill="none" stroke="var(--xr-ghost)" stroke-width="1.2" stroke-opacity=".45"/>
    </g>
    <image href="${href}" x="0" y="0" width="${PHOTO_SIZE.w}" height="${PHOTO_SIZE.h}"/>
  </svg>`;
}

/* ------------------------------------------------------------------ the posterised hidden photo */
function makePoster(img, canvas) {
  canvas.width = VIEW.w; canvas.height = VIEW.h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, -VIEW.x, -VIEW.y);
  const data = g.getImageData(0, 0, VIEW.w, VIEW.h);
  const px = data.data; const n = px.length / 4;
  const lum = new Float32Array(n); const vals = [];
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    lum[i] = (0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]) / 255;
    if (px[o + 3] > 128 && i % 7 === 0) vals.push(lum[i]);
  }
  vals.sort((a, b) => a - b);
  const cuts = POSTER_LEVELS.map((q) => vals[Math.floor(q * (vals.length - 1))] || q);
  const level = new Uint8Array(n);
  for (let i = 0; i < n; i++) level[i] = cuts.filter((c) => lum[i] > c).length;
  return { g, data, level };
}

function paintPoster(poster, t) {
  if (!poster) return;
  const pal = [t.deep, t.mid, t.acc, t.light].map(hexRgb);
  const px = poster.data.data; const { level } = poster;
  for (let i = 0; i < level.length; i++) {
    const c = pal[level[i]]; const o = i * 4;
    px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
  }
  poster.g.putImageData(poster.data, 0, 0);
}

/* ------------------------------------------------------------------ DOM */
function build(stage, ctx, id) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxxr-wrap';
  const href = new URL(PHOTO, ctx.base).href;
  wrap.innerHTML = `
    <p class="fxxr-tag"><b>Hidden layer</b>Portrait 16 (sample)</p>
    <div class="fxxr-frame" role="img" aria-label="Portrait of a man. Under the pointer, the same portrait wears a racing helmet with a mirrored visor.">
      ${baseSvg(href, id)}
      <div class="fxxr-hidden"><canvas></canvas>${helmetSvg(id)}</div>
    </div>
    <button class="fxxr-toggle" type="button" aria-pressed="false" aria-label="Show the whole hidden layer"><i></i>X-ray</button>`;
  stage.append(style, wrap);
  return {
    style, wrap, href,
    frame: wrap.querySelector('.fxxr-frame'),
    hidden: wrap.querySelector('.fxxr-hidden'),
    canvas: wrap.querySelector('canvas'),
    toggle: wrap.querySelector('.fxxr-toggle'),
  };
}

const LOAD_TRIES = 3;
const RETRY_MS = 400;
function loadImage(src, tries = LOAD_TRIES) {
  const img = new Image(); img.decoding = 'async'; img.src = src;
  return img.decode().then(() => img).catch((err) => {
    if (tries <= 1) throw err;
    return new Promise((res) => { setTimeout(res, RETRY_MS); }).then(() => loadImage(src, tries - 1));
  });
}

/* ------------------------------------------------------------------ the lens */
function createLens(el, ctx) {
  const s = { x: 0, y: 0, tx: 0, ty: 0, r: 0, tr: 0, x2: 0, y2: 0, fw: 1, fh: 1, full: false };
  const toPx = (vx, vy) => [((vx - VIEW.x) / VIEW.w) * s.fw, ((vy - VIEW.y) / VIEW.h) * s.fh];
  const baseR = () => s.fw * LENS_FRAC;
  const fullR = () => Math.hypot(s.fw, s.fh) * 1.05;
  const apply = () => {
    const r2 = s.full ? 0 : s.r * TRAIL_SCALE;
    el.hidden.classList.toggle('is-on', s.r > 0.5);
    const st = el.hidden.style;
    st.setProperty('--x1', `${s.x.toFixed(1)}px`); st.setProperty('--y1', `${s.y.toFixed(1)}px`);
    st.setProperty('--r1', `${Math.max(0.1, s.r).toFixed(1)}px`);
    st.setProperty('--x2', `${s.x2.toFixed(1)}px`); st.setProperty('--y2', `${s.y2.toFixed(1)}px`);
    st.setProperty('--r2', `${Math.max(0.1, r2).toFixed(1)}px`);
  };
  const step = (dt, speed) => {
    const k = (ms) => 1 - Math.exp((-dt * speed) / ms);
    const kf = k(FOLLOW_MS);
    s.x += (s.tx - s.x) * kf; s.y += (s.ty - s.y) * kf;
    const kt = k(TRAIL_MS);
    s.x2 += (s.x - s.x2) * kt; s.y2 += (s.y - s.y2) * kt;
    s.r += (s.tr - s.r) * k(s.full ? FULL_MS : (s.tr > s.r ? GROW_MS : SHRINK_MS));
    if (s.tr === 0 && s.r < 0.5) { s.r = 0; s.x2 = s.x = s.tx; s.y2 = s.y = s.ty; }
    apply();
    return Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) + Math.abs(s.x - s.x2) + Math.abs(s.y - s.y2) + Math.abs(s.tr - s.r) < SETTLE_PX;
  };
  const snap = () => { s.x = s.tx; s.y = s.ty; s.x2 = s.tx; s.y2 = s.ty; s.r = s.tr; apply(); };
  return { s, toPx, baseR, fullR, apply, step, snap };
}

/* ------------------------------------------------------------------ the loop: lerps until settled, then stops */
function createLoop(ctx, run, lens) {
  const tick = (now) => {
    run.raf = 0;
    if (document.hidden) return;
    const dt = Math.min(64, now - (run.last || now)); run.last = now;
    ctx.frames.count++;
    if (run.intro) run.script(now);
    const settled = lens.step(dt, run.speed);
    if (!settled || run.intro) run.raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (ctx.reduced) { lens.snap(); return; }
    if (!run.raf && !document.hidden) { run.last = 0; run.raf = requestAnimationFrame(tick); }
  };
  const stop = () => { cancelAnimationFrame(run.raf); run.raf = 0; };
  return { kick, stop };
}

/* ------------------------------------------------------------------ scripted paths: the intro sweep, the mini loop */
function createScript(ctx, run, lens, loop) {
  const at = (vx, vy, r) => { const [x, y] = lens.toPx(vx, vy); lens.s.tx = x; lens.s.ty = y; lens.s.tr = r; };
  run.script = (now) => {
    const p = ((now - run.intro.t0) * run.speed) / run.intro.ms;
    if (ctx.mini) {
      const a = p * Math.PI * 2;
      at(HEAD.x + Math.sin(a) * 92, HEAD.y + 40 + Math.sin(a * 2) * 70, lens.baseR() * 1.25);
      return;
    }
    if (p >= 1) { run.intro = null; lens.s.tr = 0; return; }
    const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    at(HEAD.x - 70 + e * 150, HEAD.y + 6 - Math.sin(p * Math.PI) * 14, p < 0.82 ? lens.baseR() : 0);
  };
  const start = () => {
    run.intro = { t0: performance.now(), ms: ctx.mini ? MINI_LOOP_MS : INTRO_MS };
    const [x, y] = lens.toPx(HEAD.x - 70, HEAD.y + 6);
    Object.assign(lens.s, { x, y, x2: x, y2: y, tx: x, ty: y, r: 0, tr: lens.baseR() });
    loop.kick();
  };
  return { at, start };
}

/* ------------------------------------------------------------------ pointer, touch and the keyboard toggle */
function bindInput(el, run, lens, loop) {
  const local = (e) => { const r = el.frame.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const follow = (e) => {
    if (e.pointerType === 'touch' && !run.inside) return;
    run.intro = null; run.inside = true;
    const [x, y] = local(e); lens.s.tx = x; lens.s.ty = y;
    if (!lens.s.full) lens.s.tr = lens.baseR();
    if (lens.s.r < 0.5) { lens.s.x = lens.s.x2 = x; lens.s.y = lens.s.y2 = y; }
    loop.kick();
  };
  const leave = (e) => {
    if (e && e.pointerType === 'touch' && e.type === 'pointerleave') return;
    run.inside = false;
    if (!lens.s.full) lens.s.tr = 0;
    loop.kick();
  };
  const down = (e) => { if (e.pointerType === 'touch') { run.inside = true; el.frame.setPointerCapture(e.pointerId); follow(e); } };
  const up = (e) => { if (e.pointerType === 'touch') leave(); };
  const setFull = (on) => {
    run.intro = null; lens.s.full = on;
    el.toggle.setAttribute('aria-pressed', String(on));
    el.toggle.setAttribute('aria-label', on ? 'Hide the hidden layer' : 'Show the whole hidden layer');
    const [x, y] = lens.toPx(HEAD.x, HEAD.y);
    if (on) { lens.s.tx = x; lens.s.ty = y; lens.s.tr = lens.fullR(); if (lens.s.r < 0.5) { lens.s.x = lens.s.x2 = x; lens.s.y = lens.s.y2 = y; } }
    else lens.s.tr = run.inside ? lens.baseR() : 0;
    loop.kick();
  };
  const onToggle = () => setFull(!lens.s.full);
  const onVis = () => { if (!document.hidden && (run.intro || lens.s.r !== lens.s.tr)) loop.kick(); };
  const on = [['pointermove', follow], ['pointerenter', follow], ['pointerdown', down], ['pointerleave', leave], ['pointerup', up], ['pointercancel', leave]];
  on.forEach(([n, f]) => el.frame.addEventListener(n, f));
  el.toggle.addEventListener('click', onToggle);
  document.addEventListener('visibilitychange', onVis);
  return () => {
    on.forEach(([n, f]) => el.frame.removeEventListener(n, f));
    el.toggle.removeEventListener('click', onToggle);
    document.removeEventListener('visibilitychange', onVis);
  };
}

function watchSize(el, lens) {
  const measure = () => {
    const r = el.frame.getBoundingClientRect(); const ow = lens.s.fw;
    lens.s.fw = r.width || 1; lens.s.fh = r.height || 1;
    const k = lens.s.fw / (ow || 1);
    ['x', 'y', 'tx', 'ty', 'x2', 'y2', 'r', 'tr'].forEach((p) => { lens.s[p] *= k; });
    lens.apply();
  };
  const ro = new ResizeObserver(measure); ro.observe(el.frame); measure();
  return ro;
}

async function loadPoster(el, t) {
  try {
    const poster = makePoster(await loadImage(el.href), el.canvas); paintPoster(poster, t);
    return poster;
  } catch (err) {
    const p = document.createElement('p'); p.className = 'fxxr-fail';
    p.textContent = 'The portrait could not load, so the x-ray layer is off.'; el.wrap.append(p);
    return null;
  }
}

/* ------------------------------------------------------------------ mount */
export async function mount(stage, ctx) {
  if (ctx.mini) stage.classList.add('fx-mini');
  const el = build(stage, ctx, `${++uid}`);
  let t = tones(ctx.colors, ctx.mix); paintVars(el.wrap, t);
  const lens = createLens(el, ctx);
  const poster = await loadPoster(el, t);
  const ro = watchSize(el, lens);
  const run = { speed: ctx.speed, raf: 0, last: 0, intro: null, inside: false, script: null };
  const loop = createLoop(ctx, run, lens);
  const script = createScript(ctx, run, lens, loop);
  const unbind = bindInput(el, run, lens, loop);

  const play = () => {
    loop.stop(); run.intro = null; lens.s.full = false;
    el.toggle.setAttribute('aria-pressed', 'false');
    if (ctx.reduced) { script.at(HEAD.x - 24, HEAD.y + 8, lens.baseR()); lens.snap(); return; }   /* the still: lens on the visor */
    script.start();
  };
  play();

  return {
    replay: play,
    setSpeed: (v) => { run.speed = v; },
    setColors: (c) => { t = tones(c, ctx.mix); paintVars(el.wrap, t); paintPoster(poster, t); },
    state: () => ({
      ready: !!poster, running: run.raf !== 0, intro: !!run.intro, full: lens.s.full, revealed: lens.s.r > 0.5,
      lens: { x: Math.round(lens.s.x), y: Math.round(lens.s.y), r: Math.round(lens.s.r) },
      frame: { w: Math.round(lens.s.fw), h: Math.round(lens.s.fh) },
    }),
    destroy: () => {
      loop.stop(); ro.disconnect(); unbind();
      el.style.remove(); el.wrap.remove(); stage.classList.remove('fx-mini');
    },
  };
}
