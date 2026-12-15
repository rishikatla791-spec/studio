/* fx/effects/point-cloud.js: thousands of tiny dots hold a shape over faint topographic contours, scatter into a soft
 * cloud, then spring into the next shape; the pointer pushes them aside (reel 2 #8, mkebsi.com "point cloud portrait").
 * The studio's signature motion: the same file runs on the brand book cover.
 *
 *   mountFx(el, 'point-cloud', { options: { shapes: ['dipper', 'wordmark'], autoplay: 3800, loop: false } })
 *
 * options
 *   shapes    ['dipper', 'wordmark', 'portrait']  the sequence. dipper = Seven Lights, wordmark = "rishi", portrait = a photo
 *   autoplay  4500   ms between shapes (2600 in mini). 0 = change only on Replay or a key
 *   loop      false  false: stop on the last shape. true: keep cycling (mini defaults to true)
 *   cycles    1      passes through the list before autoplay stops (ignored when loop is true)
 *   photo     'photos/03-bw-sunglasses.webp'  path from the rishi folder, a cut-out PNG/WebP with transparency works best
 *   count     auto   number of points (4,000 to 7,000 by stage area; 900 in mini)
 *
 * Technique: Float32Array particles, one damped spring per point (k 180, c 22: one small overshoot), a per-point delay so
 * the reform ripples out from the middle, and one fillRect per point batched by alpha. The rAF loop stops once every point
 * has settled and wakes on pointer, key, replay or autoplay. */

const TAU = Math.PI * 2;
const SHAPES = ['dipper', 'wordmark', 'portrait'];
const LABELS = { dipper: 'the Seven Lights mark', wordmark: 'the rishi wordmark', portrait: 'a portrait drawn in dots' };
const COUNT = { perPx: 0.0085, min: 4000, max: 7000, mini: 900, hardMax: 12000 };
const SPRING = { k: 180, c: 22 };                          /* damping ratio 0.82: one small overshoot, then rest */
const DRIFT = { k: 34, c: 8.5, wobble: 9, rate: 1.4 };     /* the soft scatter cloud */
const SCATTER_MS = 500;
const STAGGER_MS = 420;
const FADE_MS = 650;
const INTRO_MS = 260;
const SCATTER_REACH = [0.05, 0.24];                        /* share of min(w, h) a point flies out */
const SCATTER_FADE = 0.28;
const REPEL = { r: 90, rMini: 52, force: 7000 };
const LENS = { alpha: 0.22, grow: 1.6 };
const RIPPLE = { speed: 820, width: 70, force: 11000, ring: 0.22, keep: 4 };
const DOT = { size: 1.55, mini: 1.2, spread: 0.55 };
const ALPHAS = [0.16, 0.3, 0.46, 0.62, 0.8, 0.96];
const BOKEH = { share: 0.03, grow: 10, alpha: 0.26, min: 0.04, sprite: 64 };
const SETTLE = { v2: 9, off: 0.6 };
const DT_MAX = 1 / 30;
const SUBSTEP = 1 / 110;
const FIRST_DT = 1 / 60;                                   /* the first frame after a wake has no previous timestamp */
const WARM_FRAMES = 2;                                     /* never call it settled on the frame that woke the loop */
const FRAME_MIN = 15;                                      /* ms: at most about 60 draws a second, also on 120 Hz */
const DPR_MAX = 2;
const CELL = 2;                                            /* css px per density cell when sampling an image */
const SEED = 0x5eed7;
const PERF_KEEP = 240;
const DEFAULTS = { autoplay: 4500, miniAutoplay: 2600, photo: 'photos/03-bw-sunglasses.webp' };
const WORDMARK = { src: 'mark/wordmark.svg', aspect: 1725.3 / 731.3, font: '600 200px "Bricolage Grotesque"', text: 'rishi' };
const PORTRAIT = { crop: 0.62, fitW: 0.8, fitH: 0.9, floor: 0.05, gamma: 1.6, mix: 0.7, fade: 0.2 };
const DIPPER = { cluster: 1.35, halo: 0.18, haloReach: 0.45, dotGap: 2.1, dotGapMin: 4.5, dust: 0.05, gap: 7, fitW: 0.76, fitH: 0.64 };
const CONTOUR = { seed: 0xc0de, inner: 0.15, gap: 0.052, gapMini: 0.085, grow: 0.045, shift: 0.32, cx: 0.54, cy: 0.52,
  amp: 0.085, waves: [1, 2, 3, 4, 7], segs: 160, index: 5, alpha: 0.8 };
const LOAD_TIMEOUT = 6000;

/* the Seven Lights geometry (mark units, viewBox 264.33 x 157.83); window.SEVEN.STARS wins when seven.js is on the page */
const FALLBACK_STARS = {
  alkaid: { x: 16.55, y: 141.28, r: 10.55 }, mizar: { x: 49.82, y: 85.16, r: 8.9 }, alioth: { x: 91.94, y: 74.81, r: 11.0 },
  megrez: { x: 146.32, y: 64.08, r: 5.41 }, phecda: { x: 176.75, y: 97.46, r: 8.08 }, merak: { x: 249.99, y: 70.59, r: 8.34 },
  dubhe: { x: 247.33, y: 16.9, r: 10.9 },
};
const LINE = ['alkaid', 'mizar', 'alioth', 'megrez', 'dubhe', 'merak', 'phecda', 'megrez'];
const LIT = 'dubhe';

const CSS = `
.fxpc-bg, .fxpc-pts { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.fxpc-hit { position: absolute; inset: 0; touch-action: pan-y; outline: none; -webkit-tap-highlight-color: transparent; }
.fxpc-hit:focus-visible { outline: 2px solid var(--fx-accent); outline-offset: -4px; }
.fxpc-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; margin: 0; }
.fxpc-msg { position: absolute; inset: auto 0 0; margin: 0; padding: 4cqmin; font: 400 clamp(12px, 2.4cqw, 16px)/1.4 'Geist Mono', ui-monospace, monospace; color: var(--fx-muted); }
`;

/* ------------------------------------------------------------------ small helpers */
const mulberry32 = (seed) => {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t) => 1 - (1 - t) ** 3;
const bucketOf = (a) => Math.max(0, Math.min(ALPHAS.length - 1, Math.round((a - ALPHAS[0]) / (ALPHAS[1] - ALPHAS[0]))));
const starTable = () => (window.SEVEN && window.SEVEN.STARS) || FALLBACK_STARS;

function fitRect(aspect, maxW, maxH, w, h) {
  let rw = maxW; let rh = rw / aspect;
  if (rh > maxH) { rh = maxH; rw = rh * aspect; }
  return { x: (w - rw) / 2, y: (h - rh) / 2, w: rw, h: rh };
}

function rasterize(gw, gh, drawFn) {
  const c = document.createElement('canvas'); c.width = gw; c.height = gh;
  const g = c.getContext('2d', { willReadFrequently: true });
  drawFn(g);
  const data = g.getImageData(0, 0, gw, gh).data;
  c.width = 0; c.height = 0;
  return data;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => reject(new Error(`Timed out loading ${src}`)), LOAD_TIMEOUT);
    img.decoding = 'async';
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); reject(new Error(`Could not load ${src}`)); };
    img.src = src;
  });
}

/* ------------------------------------------------------------------ options and assets */
function readOptions(ctx) {
  const o = ctx.options || {};
  const shapes = (Array.isArray(o.shapes) ? o.shapes : SHAPES).filter((s) => SHAPES.includes(s));
  return {
    shapes: shapes.length ? shapes : [SHAPES[0]],
    autoplay: Number.isFinite(o.autoplay) ? Math.max(0, o.autoplay) : (ctx.mini ? DEFAULTS.miniAutoplay : DEFAULTS.autoplay),
    loop: typeof o.loop === 'boolean' ? o.loop : !!ctx.mini,
    cycles: Number.isFinite(o.cycles) && o.cycles >= 1 ? Math.floor(o.cycles) : 1,
    photo: typeof o.photo === 'string' && o.photo ? o.photo : DEFAULTS.photo,
    count: Number.isFinite(o.count) ? Math.max(200, Math.min(COUNT.hardMax, Math.round(o.count))) : 0,
  };
}

async function textWordmark() {
  if (document.fonts) {
    await document.fonts.ready;
    await document.fonts.load(WORDMARK.font).catch(() => null);
  }
  const g = document.createElement('canvas').getContext('2d');
  g.font = WORDMARK.font;
  const m = g.measureText(WORDMARK.text);
  const asc = m.actualBoundingBoxAscent; const tall = asc + m.actualBoundingBoxDescent;
  const wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  return {
    aspect: wide / tall,
    draw: (c, gw, gh) => { const s = gh / tall; c.scale(s, s); c.font = WORDMARK.font; c.fillStyle = '#000'; c.fillText(WORDMARK.text, m.actualBoundingBoxLeft, asc); },
  };
}

async function loadWordmark(base) {
  try {
    const img = await loadImage(new URL(WORDMARK.src, base).href);
    return { aspect: WORDMARK.aspect, draw: (g, gw, gh) => g.drawImage(img, 0, 0, gw, gh) };
  } catch (err) {
    return textWordmark();                                 /* the SVG failed: sample live Bricolage text instead */
  }
}

async function loadAssets(o, base) {
  const out = { wordmark: null, photo: null, errors: [] };
  const jobs = [];
  if (o.shapes.includes('wordmark')) jobs.push(loadWordmark(base).then((a) => { out.wordmark = a; }, (e) => out.errors.push(e.message)));
  if (o.shapes.includes('portrait')) jobs.push(loadImage(new URL(o.photo, base).href).then((img) => { out.photo = img; }, (e) => out.errors.push(e.message)));
  await Promise.all(jobs);
  return out;
}

/* ------------------------------------------------------------------ shapes: N targets with an alpha bucket and accent flag */
function newShape(N) {
  return { tx: new Float32Array(N), ty: new Float32Array(N), b: new Uint8Array(N), acc: new Uint8Array(N), n: 0 };
}
function put(s, x, y, a, acc = 0) {
  if (s.n >= s.tx.length) return;
  s.tx[s.n] = x; s.ty[s.n] = y; s.b[s.n] = bucketOf(a); s.acc[s.n] = acc; s.n++;
}

function shuffleShape(s, rnd) {                            /* random assignment, so points cross the stage when they reform */
  const { tx, ty, b, acc } = s;
  for (let i = tx.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    let t = tx[i]; tx[i] = tx[j]; tx[j] = t; t = ty[i]; ty[i] = ty[j]; ty[j] = t;
    t = b[i]; b[i] = b[j]; b[j] = t; t = acc[i]; acc[i] = acc[j]; acc[j] = t;
  }
}

function buildLists(s) {                                   /* point indices grouped by colour and alpha, for batched drawing */
  const B = ALPHAS.length; const N = s.tx.length;
  const counts = new Uint32Array(B * 2);
  for (let i = 0; i < N; i++) counts[s.acc[i] * B + s.b[i]]++;
  const lists = Array.from({ length: B * 2 }, (_, k) => new Uint16Array(counts[k]));
  const fill = new Uint32Array(B * 2);
  for (let i = 0; i < N; i++) { const k = s.acc[i] * B + s.b[i]; lists[k][fill[k]++] = i; }
  return { ink: lists.slice(0, B), accent: lists.slice(B) };
}

function finish(s, rnd, name, cx, cy) {
  const N = s.tx.length;
  if (!s.n) put(s, cx, cy, 0.5);
  for (let i = s.n; i < N; i++) {                          /* any shortfall doubles up on existing points */
    const j = Math.floor(rnd() * s.n);
    s.tx[i] = s.tx[j] + rnd() - 0.5; s.ty[i] = s.ty[j] + rnd() - 0.5; s.b[i] = s.b[j]; s.acc[i] = s.acc[j];
  }
  s.n = N;
  shuffleShape(s, rnd);
  s.name = name;
  s.lists = buildLists(s);
  return s;
}

/* the Big Dipper: seven dense round clusters sized by real brightness, faint dotted joins, a little dust */
function dipperLayout(w, h, mini) {
  const S = starTable(); const pad = DIPPER.cluster * (1 + DIPPER.haloReach);
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  Object.values(S).forEach((s) => {
    x0 = Math.min(x0, s.x - s.r * pad); y0 = Math.min(y0, s.y - s.r * pad);
    x1 = Math.max(x1, s.x + s.r * pad); y1 = Math.max(y1, s.y + s.r * pad);
  });
  const bw = x1 - x0; const bh = y1 - y0;
  const fw = mini ? 0.86 : w < h ? 0.9 : DIPPER.fitW; const fh = mini ? 0.78 : DIPPER.fitH;
  const scale = Math.min((w * fw) / bw, (h * fh) / bh);
  const ox = (w - bw * scale) / 2 - x0 * scale; const oy = (h - bh * scale) / 2 - y0 * scale;
  return {
    S, scale, box: { x: ox + x0 * scale, y: oy + y0 * scale, w: bw * scale, h: bh * scale },
    at: (k) => ({ x: ox + S[k].x * scale, y: oy + S[k].y * scale, R: S[k].r * scale * DIPPER.cluster }),
  };
}

function addDust(s, L, n, rnd) {
  const { x, y, w, h } = L.box; const grow = 0.12;
  for (let i = 0; i < n; i++) {
    put(s, x - w * grow + rnd() * w * (1 + grow * 2), y - h * grow + rnd() * h * (1 + grow * 2), 0.08 + 0.14 * rnd());
  }
}

function addLines(s, L, rnd) {                            /* dotted joins: one point every dotGap mark units */
  const segs = [];
  for (let i = 1; i < LINE.length; i++) {
    const a = L.at(LINE[i - 1]); const b = L.at(LINE[i]);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const g1 = a.R * (1 + DIPPER.haloReach * 0.6) + DIPPER.gap * L.scale;
    const g2 = b.R * (1 + DIPPER.haloReach * 0.6) + DIPPER.gap * L.scale;
    const len = d - g1 - g2;
    if (len <= 0) continue;
    const ux = (b.x - a.x) / d; const uy = (b.y - a.y) / d;
    segs.push({ x: a.x + ux * g1, y: a.y + uy * g1, ux, uy, len });
  }
  segs.forEach((g) => {
    const cnt = Math.max(2, Math.round(g.len / Math.max(DIPPER.dotGapMin, DIPPER.dotGap * L.scale)));
    for (let j = 0; j < cnt; j++) {
      const p = ((j + 0.5) / cnt) * g.len;
      put(s, g.x + g.ux * p, g.y + g.uy * p, 0.3 + 0.12 * rnd());
    }
  });
}

function addClusters(s, L, n, rnd) {
  const names = Object.keys(L.S);
  const weights = names.map((k) => L.S[k].r ** 2); const sum = weights.reduce((p, q) => p + q, 0);
  let left = n;
  names.forEach((k, idx) => {
    const c = L.at(k); const acc = k === LIT ? 1 : 0;
    const cnt = idx === names.length - 1 ? left : Math.round((n * weights[idx]) / sum);
    left -= cnt;
    for (let j = 0; j < cnt; j++) {
      const halo = rnd() < DIPPER.halo; const ang = rnd() * TAU;
      const rr = halo ? c.R * (0.85 + DIPPER.haloReach * rnd() ** 1.6) : c.R * Math.sqrt(rnd());
      const alpha = halo ? 0.14 + 0.2 * rnd() : (0.5 + 0.5 * (1 - (rr / c.R) * 0.7)) * (0.7 + 0.3 * rnd());
      put(s, c.x + Math.cos(ang) * rr, c.y + Math.sin(ang) * rr, alpha, acc);
    }
  });
}

function buildDipper(N, w, h, mini, rnd) {
  const L = dipperLayout(w, h, mini); const s = newShape(N);
  addDust(s, L, Math.round(N * DIPPER.dust), rnd);
  addLines(s, L, rnd);
  addClusters(s, L, N - s.n, rnd);
  const shape = finish(s, rnd, 'dipper', w / 2, h / 2);
  shape.stars = Object.fromEntries(Object.keys(L.S).map((k) => { const c = L.at(k); return [k, [Math.round(c.x), Math.round(c.y), Math.round(c.R)]]; }));
  return shape;
}

/* stratified walk over a density grid, visiting cells in a shuffled order: every cell gets its fair share of points
 * (no clumps, no holes) without the row-aligned bands a scanline walk leaves behind */
function cellOrder(n, rnd) {
  const order = new Uint32Array(n);
  for (let k = 0; k < n; k++) order[k] = k;
  for (let k = n - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); const t = order[k]; order[k] = order[j]; order[j] = t; }
  return order;
}

function sampleGrid(N, rect, gw, gh, dens, alphaOf, rnd) {
  const s = newShape(N); let total = 0;
  for (let k = 0; k < dens.length; k++) total += dens[k];
  if (total <= 0) return s;
  const step = total / N; const cw = rect.w / gw; const ch = rect.h / gh; const order = cellOrder(dens.length, rnd);
  let acc = 0; let next = rnd() * step;
  for (let q = 0; q < order.length && s.n < N; q++) {
    const k = order[q]; const d = dens[k];
    if (d <= 0) continue;
    acc += d;
    while (next < acc && s.n < N) {
      const i = k % gw; const j = (k - i) / gw;
      put(s, rect.x + (i + rnd()) * cw, rect.y + (j + rnd()) * ch, alphaOf(k, rnd));
      next += step;
    }
  }
  return s;
}

function buildWordmark(N, w, h, mini, mark, rnd) {
  const rect = fitRect(mark.aspect, w * (mini || w < h ? 0.86 : 0.72), h * (mini ? 0.56 : 0.44), w, h);
  const gw = Math.max(8, Math.round(rect.w / CELL)); const gh = Math.max(4, Math.round(rect.h / CELL));
  const data = rasterize(gw, gh, (g) => mark.draw(g, gw, gh));
  const dens = new Float32Array(gw * gh);
  for (let k = 0; k < dens.length; k++) dens[k] = data[k * 4 + 3] / 255;
  return finish(sampleGrid(N, rect, gw, gh, dens, (k, r) => 0.5 + 0.48 * r(), rnd), rnd, 'wordmark', w / 2, h / 2);
}

/* tone per cell, histogram-equalised inside the cut-out so the features (glasses, lips, jaw) get their share of points.
 * Tone follows the ink: darkness on light grounds, lightness on dark grounds, so the face always reads as a positive. */
function portraitTones(data, n, dark) {
  const tone = new Float32Array(n); const alpha = new Float32Array(n); const hist = new Float32Array(256);
  for (let k = 0; k < n; k++) {
    const o = k * 4; const a = data[o + 3] / 255;
    if (a < 0.04) continue;
    const lum = (0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]) / 255;
    const v = Math.round((dark ? lum : 1 - lum) * 255);
    tone[k] = v; alpha[k] = a; hist[v] += a;
  }
  let run = 0; const total = hist.reduce((p, q) => p + q, 0) || 1; const cdf = new Float32Array(256);
  for (let v = 0; v < 256; v++) { run += hist[v]; cdf[v] = run / total; }
  for (let k = 0; k < n; k++) if (alpha[k]) tone[k] = PORTRAIT.mix * cdf[tone[k]] + (1 - PORTRAIT.mix) * (tone[k] / 255);
  return { tone, alpha };
}

function buildPortrait(N, w, h, mini, img, dark, rnd) {
  const sw = img.naturalWidth; const sh = Math.round(img.naturalHeight * PORTRAIT.crop);
  const rect = fitRect(sw / sh, w * (w < h ? 0.9 : PORTRAIT.fitW), h * (mini ? 0.92 : PORTRAIT.fitH), w, h);
  const gw = Math.max(8, Math.round(rect.w / CELL)); const gh = Math.max(8, Math.round(rect.h / CELL));
  const data = rasterize(gw, gh, (g) => g.drawImage(img, 0, 0, sw, sh, 0, 0, gw, gh));
  const { tone, alpha } = portraitTones(data, gw * gh, dark);
  const dens = new Float32Array(gw * gh); const fadeRows = gh * PORTRAIT.fade;
  for (let k = 0; k < dens.length; k++) {
    if (!alpha[k]) continue;
    const edge = Math.min(1, (gh - Math.floor(k / gw)) / fadeRows);   /* dissolve the crop line instead of cutting it */
    dens[k] = alpha[k] * edge * (PORTRAIT.floor + tone[k] ** PORTRAIT.gamma);
  }
  const s = sampleGrid(N, rect, gw, gh, dens, (k, r) => 0.28 + 0.68 * tone[k] * (0.75 + 0.25 * r()), rnd);
  return finish(s, rnd, 'portrait', w / 2, h / 2);
}

/* ------------------------------------------------------------------ the contour layer, drawn once per size or colour */
function ringPath(g, cx, cy, r, k, waves) {
  g.beginPath();
  for (let s = 0; s <= CONTOUR.segs; s++) {
    const a = (s / CONTOUR.segs) * TAU; let m = 1;
    for (let q = 0; q < waves.length; q++) { const wv = waves[q]; m += wv.a * Math.sin(wv.j * a + wv.ph + wv.drift * k); }
    const x = cx + Math.cos(a) * r * m; const y = cy + Math.sin(a) * r * m * 0.86;
    if (s) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
}

function drawContours(g, w, h, dpr, color, mini) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const rnd = mulberry32(CONTOUR.seed); const m = Math.min(w, h);
  const waves = CONTOUR.waves.map((j) => ({ j, a: (CONTOUR.amp / j) * (0.6 + 0.8 * rnd()), ph: rnd() * TAU, drift: (rnd() - 0.5) * 0.6 }));
  const gap = m * (mini ? CONTOUR.gapMini : CONTOUR.gap); const reach = Math.hypot(w, h) * 1.1;
  g.strokeStyle = color; g.lineJoin = 'round';
  let r = m * CONTOUR.inner;
  for (let k = 0; r < reach; k++) {
    const cx = w * CONTOUR.cx + k * gap * CONTOUR.shift; const cy = h * CONTOUR.cy + k * gap * CONTOUR.shift * 0.4;
    ringPath(g, cx, cy, r, k, waves);
    const major = k % CONTOUR.index === CONTOUR.index - 1;   /* index contours, like a survey map */
    g.globalAlpha = major ? 1 : CONTOUR.alpha; g.lineWidth = major ? 1.2 : 0.75;
    g.stroke();
    r += gap * (1 + k * CONTOUR.grow);
  }
  g.globalAlpha = 1;
}

function makeSprite(color) {                               /* a soft disc for the out-of-focus points in the cloud */
  const c = document.createElement('canvas'); c.width = BOKEH.sprite; c.height = BOKEH.sprite;
  const g = c.getContext('2d'); const r = BOKEH.sprite / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, color); grad.addColorStop(0.55, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.globalAlpha = 1;
  g.beginPath(); g.arc(r, r, r, 0, TAU); g.fill();
  return c;
}

/* ------------------------------------------------------------------ simulation */
function createSim(N, rnd, mini) {
  const f = () => new Float32Array(N);
  const S = {
    N, px: f(), py: f(), vx: f(), vy: f(), sx: f(), sy: f(), delay: f(), size: f(), seed: f(),
    near: new Uint8Array(N), bokeh: new Uint8Array(N), t: 0, phase: 'rest', scatterAt: -99, reformAt: -99, maxDelay: 0,
    shape: null, drawShape: null, ripples: [], force: new Float32Array(2), maxV2: 0, maxOff2: 0,
  };
  const base = mini ? DOT.mini : DOT.size; const bok = [];
  for (let i = 0; i < N; i++) {
    S.size[i] = base * (1 - DOT.spread / 2 + DOT.spread * rnd());
    S.seed[i] = rnd();
    if (rnd() < BOKEH.share) { S.bokeh[i] = 1; bok.push(i); }
  }
  S.bokehIdx = Uint16Array.from(bok);
  return S;
}

function rippleForce(S, x, y) {
  let fx = 0; let fy = 0;
  for (let q = 0; q < S.ripples.length; q++) {
    const rp = S.ripples[q]; const dx = x - rp.x; const dy = y - rp.y;
    const d = Math.sqrt(dx * dx + dy * dy); const band = Math.abs(d - rp.r);
    if (band < RIPPLE.width && d > 0.5) { const f = (RIPPLE.force * (1 - band / RIPPLE.width) * rp.life) / d; fx += dx * f; fy += dy * f; }
  }
  S.force[0] = fx; S.force[1] = fy;
}

function stepSim(S, dt, P) {
  const { px, py, vx, vy, sx, sy, delay, seed, near, N } = S; const T = S.shape; const t = S.t;
  const drifting = S.phase !== 'rest'; const reformAt = S.reformAt;
  const r2 = P.on ? P.r * P.r : 0; const rip = S.ripples.length > 0;
  let maxV2 = 0; let maxOff2 = 0;
  for (let i = 0; i < N; i++) {
    let x = px[i]; let y = py[i]; let u = vx[i]; let v = vy[i]; let gx; let gy; let k; let c;
    if (drifting && t < reformAt + delay[i]) {
      const ph = seed[i] * TAU;
      gx = sx[i] + Math.sin(t * DRIFT.rate + ph) * DRIFT.wobble; gy = sy[i] + Math.cos(t * DRIFT.rate * 0.83 + ph * 1.7) * DRIFT.wobble;
      k = DRIFT.k; c = DRIFT.c;
    } else { gx = T.tx[i]; gy = T.ty[i]; k = SPRING.k; c = SPRING.c; }
    let ax = k * (gx - x) - c * u; let ay = k * (gy - y) - c * v;
    near[i] = 0;
    if (r2) {
      const dx = x - P.x; const dy = y - P.y; const d2 = dx * dx + dy * dy;
      if (d2 < r2) { const d = Math.sqrt(d2) || 1e-3; const q = 1 - d / P.r; const f = (REPEL.force * q * q) / d; ax += dx * f; ay += dy * f; near[i] = 1; }
    }
    if (rip) { rippleForce(S, x, y); ax += S.force[0]; ay += S.force[1]; }
    u += ax * dt; v += ay * dt; x += u * dt; y += v * dt;
    px[i] = x; py[i] = y; vx[i] = u; vy[i] = v;
    const s2 = u * u + v * v; if (s2 > maxV2) maxV2 = s2;
    const ox = gx - x; const oy = gy - y; const o2 = ox * ox + oy * oy; if (o2 > maxOff2) maxOff2 = o2;
  }
  S.maxV2 = maxV2; S.maxOff2 = maxOff2; S.t = t + dt;
}

function scatterAmount(S) {
  if (S.t < S.reformAt) return easeOut(clamp01((S.t - S.scatterAt) / (SCATTER_MS / 1000)));
  return 1 - easeOut(clamp01((S.t - S.reformAt) / (FADE_MS / 1000)));
}

function startTransition(S, next, w, h, rnd, intro) {
  const cx = w / 2; const cy = h / 2; const m = Math.min(w, h);
  for (let i = 0; i < S.N; i++) {
    if (intro) { S.sx[i] = S.px[i]; S.sy[i] = S.py[i]; } else {
      const ang = Math.atan2(S.py[i] - cy, S.px[i] - cx) + (rnd() - 0.5) * 1.2;
      const dist = m * (SCATTER_REACH[0] + (SCATTER_REACH[1] - SCATTER_REACH[0]) * rnd() ** 1.5) * (S.bokeh[i] ? 1.8 : 1);
      S.sx[i] = S.px[i] + Math.cos(ang) * dist; S.sy[i] = S.py[i] + Math.sin(ang) * dist;
    }
    const dn = Math.min(1, Math.hypot(next.tx[i] - cx, next.ty[i] - cy) / (0.5 * m));   /* the middle lands first */
    S.delay[i] = (STAGGER_MS / 1000) * (0.55 * dn + 0.45 * rnd());
  }
  S.shape = next; S.phase = 'scatter'; S.maxDelay = STAGGER_MS / 1000;
  S.scatterAt = intro ? S.t - SCATTER_MS / 1000 : S.t;
  S.reformAt = S.t + (intro ? INTRO_MS : SCATTER_MS) / 1000;
  if (intro) S.drawShape = next;
}

/* ------------------------------------------------------------------ drawing */
function drawPass(g, S, lists, color, fade, bok, lens) {
  const { px, py, size, near, bokeh } = S; const want = lens ? 1 : 0; const grow = lens ? LENS.grow : 1;
  g.fillStyle = color;
  for (let b = 0; b < lists.length; b++) {
    const L = lists[b];
    if (!L.length) continue;
    g.globalAlpha = lens ? LENS.alpha : ALPHAS[b] * fade;
    for (let k = 0; k < L.length; k++) {
      const i = L[k];
      if (near[i] !== want || (bok && bokeh[i])) continue;
      const s = size[i] * grow;
      g.fillRect(px[i] - s / 2, py[i] - s / 2, s, s);
    }
  }
}

function drawBokeh(g, S, sprite, amt) {
  g.globalAlpha = BOKEH.alpha * amt;
  const idx = S.bokehIdx;
  for (let k = 0; k < idx.length; k++) {
    const i = idx[k]; const s = S.size[i] * (1 + BOKEH.grow * amt * (0.35 + S.seed[i]));
    g.drawImage(sprite, S.px[i] - s / 2, S.py[i] - s / 2, s, s);
  }
}

function drawRipples(g, S, color) {
  g.strokeStyle = color; g.lineWidth = 1;
  S.ripples.forEach((rp) => {
    g.globalAlpha = RIPPLE.ring * rp.life;
    g.beginPath(); g.arc(rp.x, rp.y, Math.max(0, rp.r), 0, TAU); g.stroke();
  });
}

function buildDom(stage, mini) {
  const style = document.createElement('style'); style.textContent = CSS;
  const bg = document.createElement('canvas'); bg.className = 'fxpc-bg'; bg.setAttribute('aria-hidden', 'true');
  const pts = document.createElement('canvas'); pts.className = 'fxpc-pts'; pts.setAttribute('aria-hidden', 'true');
  const hit = document.createElement('div'); hit.className = 'fxpc-hit';
  if (mini) hit.setAttribute('aria-hidden', 'true'); else { hit.tabIndex = 0; hit.setAttribute('role', 'button'); }
  const live = document.createElement('p'); live.className = 'fxpc-sr'; live.setAttribute('aria-live', 'polite');
  stage.append(style, bg, pts, hit, live);
  const g = pts.getContext('2d'); const gb = bg.getContext('2d');
  return { style, bg, pts, hit, live, g, gb, dpr: Math.min(DPR_MAX, window.devicePixelRatio || 1) };
}

/* ------------------------------------------------------------------ the controller */
class Cloud {
  constructor(stage, ctx, opts, assets) {
    Object.assign(this, { stage, ctx, o: opts, assets, colors: ctx.colors, speed: ctx.speed, reduced: ctx.reduced, mini: ctx.mini });
    this.pointer = { on: false, x: 0, y: 0, r: ctx.mini ? REPEL.rMini : REPEL.r };
    this.seq = opts.shapes.filter((n) => n === 'dipper' || (n === 'wordmark' && assets.wordmark) || (n === 'portrait' && assets.photo));
    if (!this.seq.length) this.seq = ['dipper'];
    Object.assign(this, { index: 0, pass: 0, raf: 0, relayoutRaf: 0, timer: 0, due: 0, remaining: null, last: 0, lastDraw: 0, settled: false, dead: false });
    this.times = []; this.w = 0; this.h = 0;
    this.dom = buildDom(stage, ctx.mini);
    this.sprite = makeSprite(this.colors.ink);
    this.rnd = mulberry32(SEED);
    const w0 = stage.clientWidth || 300; const h0 = stage.clientHeight || 190;
    this.N = opts.count || (ctx.mini ? COUNT.mini : Math.max(COUNT.min, Math.min(COUNT.max, Math.round(w0 * h0 * COUNT.perPx))));
    this.S = createSim(this.N, this.rnd, ctx.mini);
    this.tick = this.tick.bind(this);
  }

  start() {
    this.layout(true);
    this.bind();
    const first = this.shapes[this.seq[0]];
    this.announce();
    if (this.reduced) { this.snapTo(first); return; }
    const m = Math.min(this.w, this.h); const S = this.S;
    for (let i = 0; i < S.N; i++) {                        /* open from a loose cloud that condenses into the first shape */
      const a = this.rnd() * TAU; const r = m * 0.45 * Math.sqrt(this.rnd());
      S.px[i] = this.w / 2 + Math.cos(a) * r; S.py[i] = this.h / 2 + Math.sin(a) * r * 0.8;
    }
    startTransition(S, first, this.w, this.h, this.rnd, true);
    this.wake();
    this.schedule();
  }

  layout(first) {
    const w = Math.max(1, this.stage.clientWidth || 300); const h = Math.max(1, this.stage.clientHeight || 190);
    const kx = this.w ? w / this.w : 1; const ky = this.h ? h / this.h : 1;
    this.w = w; this.h = h;
    const { dpr, bg, pts } = this.dom;
    [bg, pts].forEach((c) => { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); });
    this.paintContours();
    this.buildShapes();
    if (!first) this.rescale(kx, ky);
  }

  buildShapes() {
    const { N, w, h, mini, rnd, assets } = this;
    this.shapes = {};
    this.seq.forEach((name) => {
      if (name === 'dipper') this.shapes.dipper = buildDipper(N, w, h, mini, rnd);
      if (name === 'wordmark') this.shapes.wordmark = buildWordmark(N, w, h, mini, assets.wordmark, rnd);
      if (name === 'portrait') this.shapes.portrait = buildPortrait(N, w, h, mini, assets.photo, this.colors.dark, rnd);
    });
  }

  rescale(kx, ky) {
    const S = this.S;
    for (let i = 0; i < S.N; i++) { S.px[i] *= kx; S.py[i] *= ky; S.sx[i] *= kx; S.sy[i] *= ky; }
    S.ripples.length = 0;
    S.shape = this.shapes[S.shape.name]; S.drawShape = this.shapes[S.drawShape.name];
    if (this.reduced) this.snapTo(S.shape); else this.wake();
  }

  paintContours() { drawContours(this.dom.gb, this.w, this.h, this.dom.dpr, this.colors.line, this.mini); }

  bind() {
    const { hit } = this.dom;
    this.onMove = (e) => { if (this.reduced) return; this.setPointer(e); this.wake(); };
    this.onLeave = () => { if (!this.pointer.on) return; this.pointer.on = false; this.wake(); };
    this.onDown = (e) => this.ripple(e);
    this.onUp = (e) => { if (e.pointerType !== 'mouse') this.onLeave(); };
    this.onKey = (e) => this.key(e);
    this.onVis = () => this.visibility();
    hit.addEventListener('pointermove', this.onMove);
    hit.addEventListener('pointerleave', this.onLeave);
    hit.addEventListener('pointercancel', this.onLeave);
    hit.addEventListener('pointerdown', this.onDown);
    hit.addEventListener('pointerup', this.onUp);
    hit.addEventListener('keydown', this.onKey);
    document.addEventListener('visibilitychange', this.onVis);
    this.ro = new ResizeObserver(() => {
      if (this.relayoutRaf || this.dead) return;
      this.relayoutRaf = requestAnimationFrame(() => {
        this.relayoutRaf = 0;
        if (Math.abs(this.stage.clientWidth - this.w) > 1 || Math.abs(this.stage.clientHeight - this.h) > 1) this.layout(false);
      });
    });
    this.ro.observe(this.stage);
  }

  setPointer(e) {
    const r = this.stage.getBoundingClientRect();
    this.pointer.on = true; this.pointer.x = e.clientX - r.left; this.pointer.y = e.clientY - r.top;
  }

  ripple(e) {                                             /* a tap sends a ring outward that shoves the points it crosses */
    if (this.reduced) return;
    this.setPointer(e);
    if (e.pointerType === 'mouse') this.pointer.on = true;
    const { x, y } = this.pointer;
    const max = Math.hypot(Math.max(x, this.w - x), Math.max(y, this.h - y)) + RIPPLE.width;
    this.S.ripples.push({ x, y, t0: this.S.t, r: 0, life: 1, max });
    if (this.S.ripples.length > RIPPLE.keep) this.S.ripples.shift();
    this.wake();
  }

  key(e) {
    const k = e.key;
    if (k === 'Enter' || k === ' ' || k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); this.next(true); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); this.goTo(this.index - 1); }
  }

  visibility() {
    if (document.hidden) {
      cancelAnimationFrame(this.raf); this.raf = 0;
      if (this.timer) { this.remaining = Math.max(0, this.due - performance.now()); clearTimeout(this.timer); this.timer = 0; }
      return;
    }
    this.wake();
    if (this.remaining != null) this.schedule(this.remaining);
  }

  announce() {
    const label = LABELS[this.seq[this.index]];
    this.dom.live.textContent = `Showing ${label}.`;
    if (!this.mini) this.dom.hit.setAttribute('aria-label', `Point cloud showing ${label}. Press Enter for the next shape.`);
  }

  goTo(i) {
    const n = this.seq.length;
    this.index = ((i % n) + n) % n;
    const shape = this.shapes[this.seq[this.index]];
    this.announce();
    if (this.reduced) { this.snapTo(shape); return; }
    startTransition(this.S, shape, this.w, this.h, this.rnd, false);
    this.wake();
    this.schedule();
  }

  next(manual) {
    if (this.index === this.seq.length - 1) this.pass = manual ? 0 : this.pass + 1;
    this.goTo(this.index + 1);
  }

  schedule(ms = this.o.autoplay / this.speed) {
    clearTimeout(this.timer); this.timer = 0; this.remaining = null;
    if (!this.o.autoplay || this.reduced || this.dead || this.seq.length < 2) return;
    const atEnd = this.index === this.seq.length - 1;
    if (atEnd && !this.o.loop && this.pass + 1 >= this.o.cycles) return;
    this.due = performance.now() + ms;
    this.timer = setTimeout(() => { this.timer = 0; this.next(false); }, ms);
  }

  snapTo(shape) {
    const S = this.S;
    S.px.set(shape.tx); S.py.set(shape.ty); S.vx.fill(0); S.vy.fill(0); S.near.fill(0);
    S.shape = shape; S.drawShape = shape; S.phase = 'rest'; S.scatterAt = -99; S.reformAt = -99; S.ripples.length = 0;
    this.settled = true;
    this.render();
  }

  wake() {
    if (this.dead || this.reduced || this.raf || document.hidden) return;
    this.settled = false; this.last = -1; this.lastDraw = 0; this.warm = WARM_FRAMES;
    this.raf = requestAnimationFrame(this.tick);
  }

  tick(now) {
    this.raf = 0;
    if (this.dead || document.hidden) return;
    if (now - this.lastDraw < FRAME_MIN) { this.raf = requestAnimationFrame(this.tick); return; }
    const dt = this.last < 0 ? FIRST_DT : Math.max(0, (now - this.last) / 1000); this.last = now; this.lastDraw = now;
    const t0 = performance.now();
    this.advance(dt);
    this.render();
    this.times.push(performance.now() - t0);
    if (this.times.length > PERF_KEEP) this.times.shift();
    this.ctx.frames.count++;
    if (this.warm > 0) this.warm--; else if (this.isSettled()) { this.settled = true; return; }
    this.raf = requestAnimationFrame(this.tick);
  }

  advance(dtReal) {
    const S = this.S; const dt = Math.min(DT_MAX, dtReal) * this.speed;
    const n = Math.max(1, Math.ceil(dt / SUBSTEP)); const h = dt / n;
    for (let k = 0; k < n; k++) {
      if (S.phase === 'scatter' && S.t >= S.reformAt) { S.phase = 'reform'; S.drawShape = S.shape; }
      if (S.phase === 'reform' && S.t >= S.reformAt + S.maxDelay) S.phase = 'rest';
      this.updateRipples();
      stepSim(S, h, this.pointer);
    }
  }

  updateRipples() {
    const S = this.S;
    for (let q = S.ripples.length - 1; q >= 0; q--) {
      const rp = S.ripples[q]; rp.r = (S.t - rp.t0) * RIPPLE.speed; rp.life = clamp01(1 - rp.r / rp.max);
      if (rp.r > rp.max) S.ripples.splice(q, 1);
    }
  }

  isSettled() {
    const S = this.S;
    return S.phase === 'rest' && S.t >= S.reformAt + FADE_MS / 1000 && !S.ripples.length
      && S.maxV2 < SETTLE.v2 && (this.pointer.on || S.maxOff2 < SETTLE.off * SETTLE.off);
  }

  render() {
    const { g, dpr } = this.dom; const S = this.S; const c = this.colors;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    const amt = this.reduced ? 0 : scatterAmount(S); const fade = 1 - SCATTER_FADE * amt; const bok = amt > BOKEH.min;
    const L = S.drawShape.lists;
    drawPass(g, S, L.ink, c.ink, fade, bok, false);
    drawPass(g, S, L.accent, c.accent, fade, bok, false);
    if (this.pointer.on) { drawPass(g, S, L.ink, c.ink, 1, bok, true); drawPass(g, S, L.accent, c.accent, 1, bok, true); }
    if (bok) drawBokeh(g, S, this.sprite, amt);
    if (S.ripples.length) drawRipples(g, S, c.ink);
    g.globalAlpha = 1;
  }

  setColors(next) {
    const toneChanged = next.dark !== this.colors.dark;
    this.colors = next;
    this.sprite = makeSprite(next.ink);
    this.paintContours();
    if (toneChanged && this.shapes.portrait) {           /* the portrait's density follows the ink, so resample it */
      const p = buildPortrait(this.N, this.w, this.h, this.mini, this.assets.photo, next.dark, this.rnd);
      this.shapes.portrait = p;
      const S = this.S;
      if (S.drawShape.name === 'portrait') S.drawShape = p;
      if (S.shape.name === 'portrait') { S.shape = p; if (this.reduced) this.snapTo(p); else this.wake(); }
    }
    this.render();
  }

  setSpeed(s) {
    const old = this.speed; this.speed = s;
    if (this.timer) this.schedule(Math.max(0, this.due - performance.now()) * (old / s));
  }

  state() {
    const S = this.S; const T = S.shape; let off = 0; let maxOff = 0;
    for (let i = 0; i < S.N; i++) {
      const d = Math.hypot(S.px[i] - T.tx[i], S.py[i] - T.ty[i]);
      if (d > 2) off++;
      if (d > maxOff) maxOff = d;
    }
    const ts = [...this.times].sort((a, b) => a - b); const avg = ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : 0;
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      shape: this.seq[this.index], index: this.index, shapes: [...this.seq], phase: S.phase, running: this.raf !== 0,
      settled: this.settled, points: S.N, offTarget: off, maxOffset: r2(maxOff), pointer: this.pointer.on, ripples: S.ripples.length,
      frameMs: r2(avg), frameP95: r2(ts[Math.floor(ts.length * 0.95)] || 0), frameMax: r2(ts[ts.length - 1] || 0), frames: ts.length,
      autoplay: this.o.autoplay, loop: this.o.loop, cycles: this.o.cycles, pass: this.pass, reduced: this.reduced,
      size: [this.w, this.h], stars: this.shapes.dipper ? this.shapes.dipper.stars : null, assetErrors: this.assets.errors,
    };
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf); cancelAnimationFrame(this.relayoutRaf); clearTimeout(this.timer);
    this.raf = 0; this.timer = 0;
    if (this.ro) this.ro.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    const { hit, bg, pts, style, live } = this.dom;
    ['pointermove', 'pointerleave', 'pointercancel', 'pointerdown', 'pointerup', 'keydown'].forEach((type, i) => {
      hit.removeEventListener(type, [this.onMove, this.onLeave, this.onLeave, this.onDown, this.onUp, this.onKey][i]);
    });
    [bg, pts].forEach((c) => { c.width = 0; c.height = 0; });
    [style, bg, pts, hit, live].forEach((el) => el.remove());
  }
}

function fallback(stage, message) {
  const style = document.createElement('style'); style.textContent = CSS;
  const p = document.createElement('p'); p.className = 'fxpc-msg'; p.textContent = message;
  stage.append(style, p);
  return { replay() {}, setSpeed() {}, setColors() {}, state: () => ({ fallback: true, message }), destroy: () => { style.remove(); p.remove(); } };
}

export async function mount(stage, ctx) {
  const opts = readOptions(ctx);
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return fallback(stage, 'Canvas drawing is unavailable in this browser, so the point cloud cannot be shown.');
  const assets = await loadAssets(opts, ctx.base);
  const cloud = new Cloud(stage, ctx, opts, assets);
  cloud.start();
  return {
    replay: () => cloud.next(true),
    setSpeed: (s) => cloud.setSpeed(s),
    setColors: (c) => cloud.setColors(c),
    state: () => cloud.state(),
    destroy: () => cloud.destroy(),
  };
}
