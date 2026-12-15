/* fx/effects/liquid-motion.js: a liquid hover over a portrait (reel 1, #16: "For hover effects").
 * A gooey blob trails the pointer and wobbles, and through it you see a second, stylised version of the same photo:
 * a contour print of the portrait in the accent. The blob is metaballs: a chain of trailing circles summed into one
 * field on a canvas, thresholded into a soft-edged shape that a moving ripple wobbles, with the print composited
 * inside it. Idle, it melts away. */

const PHOTO = 'photos/01-burgundy-shirt.webp';
const PHOTO_SIZE = { w: 1122, h: 1402 };
const VIEW = { x: 170, y: -30, w: 840, h: 790 };      /* the crop of the photo, in photo pixels */
const FACE = { x: 540, y: 190 };
const FLOOD = { x: 590, y: 400, r: 400 };            /* the pool the toggle floods: the whole figure, inside the frame */
const NODES = 8;                                      /* circles in the trailing chain */
const BLOB_R = 92;                                    /* head circle radius, in photo pixels */
const TAPER = 0.085;                                  /* each trailing circle is this much smaller */
const HEAD_MS = 45;                                   /* lerp time constants at 1x */
const CHAIN_MS = 55;
const GROW_MS = 140;
const MELT_MS = 420;
const FLOOD_MS = 380;
const DRAIN_MS = 170;
const WOBBLE = 0.09;                                  /* radius wobble, as a share of the radius */
const WOBBLE_HZ = 1.6;
const MELT_FALL = 0.12;                               /* px per ms that melting circles sink */
const IDLE_MS = 1400;                                 /* no movement for this long and the blob melts */
const SETTLE_R = 0.4;
const GONE_R = 1;                                    /* below this radius the blob is gone */
const INTRO_MS = 2200;
const MINI_LOOP_MS = 4600;
const BANDS = 7;                                      /* contour bands in the stylised print */
const RIPPLE = 0.2;                                   /* how much the moving ripple swells and dents the edge */
const GRID = 3;                                       /* photo pixels per metaball field cell */
const EDGE_K = 11;                                    /* edge sharpness of the field threshold */
const REACH = 2.6;                                    /* past this many radii a circle adds nothing visible */
const TINT = 0.42;                                    /* the blob's own colour off the figure: bg mixed toward accent */
const MAX_DPR = 1.5;                                  /* the print is only ~840px wide, so more buys nothing */
let uid = 0;

const css = `
.fxlq-wrap { position: absolute; inset: 0; background: var(--fx-bg); overflow: hidden; }
.fxlq-wrap::before { content: ""; position: absolute; left: 50%; top: 52%; width: 70cqmin; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; background: var(--fx-soft); opacity: .35; }
.fxlq-frame { position: absolute; left: 50%; bottom: 0; height: min(96cqh, calc(100cqw * ${VIEW.h / VIEW.w})); aspect-ratio: ${VIEW.w} / ${VIEW.h}; transform: translateX(-50%); touch-action: none; cursor: crosshair; }
.fxlq-frame svg, .fxlq-frame canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }
.fxlq-tag { position: absolute; left: 4cqmin; bottom: 4cqmin; margin: 0; font: 500 clamp(10px, 1.5cqw, 13px)/1.4 var(--font-mono, ui-monospace, monospace); letter-spacing: .08em; text-transform: uppercase; color: var(--fx-muted); }
.fxlq-tag b { display: block; font: 600 clamp(15px, 3cqw, 30px)/1 var(--font-display, system-ui); letter-spacing: -.02em; text-transform: none; color: var(--fx-ink); margin-bottom: .4em; }
.fxlq-toggle { position: absolute; top: 3cqmin; right: 3cqmin; min-height: 44px; min-width: 44px; padding: 0 16px; display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 999px; background: var(--fx-ink); color: var(--fx-bg); font: 500 13px/1 var(--font-mono, ui-monospace, monospace); cursor: pointer; }
.fxlq-toggle i { width: 10px; height: 12px; border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%; box-shadow: inset 0 0 0 2px currentColor; }
.fxlq-toggle[aria-pressed="true"] { background: var(--fx-accent); color: var(--fx-on-accent); box-shadow: 0 0 0 1.5px var(--fx-ink); }
.fxlq-toggle[aria-pressed="true"] i { background: currentColor; }
.fxlq-fail { pointer-events: none; position: absolute; inset: auto 0 45% 0; text-align: center; font: 500 13px/1.4 var(--font-mono, monospace); color: var(--fx-muted); }
.fx-mini .fxlq-tag, .fx-mini .fxlq-toggle { display: none; }
.fx-mini .fxlq-frame { height: 104cqh; }
@container (max-width: 520px) { .fxlq-tag { display: none; } }
`;

/* ------------------------------------------------------------------ colour */
const hexRgb = (h) => { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function printTones(c, mix) {
  const deep = mix(c.accent, '#0B0B12', 0.82);
  const light = mix(c.accent, '#FFFFFF', 0.62);
  const ramp = Array.from({ length: BANDS }, (_, i) => {
    const t = i / (BANDS - 1);
    return t < 0.5 ? mix(deep, c.accent, t * 2) : mix(c.accent, light, (t - 0.5) * 2);
  });
  return { ramp: ramp.map(hexRgb), line: hexRgb(deep) };
}

/* ------------------------------------------------------------------ the stylised print: contour bands of the photo */
function blurLum(lum, w, h, r) {
  const tmp = new Float32Array(lum.length); const out = new Float32Array(lum.length);
  const pass = (src, dst, stepA, stepB, lenA, lenB) => {
    for (let b = 0; b < lenB; b++) {
      let acc = 0; const base = b * stepB;
      for (let a = -r; a <= r; a++) acc += src[base + Math.min(lenA - 1, Math.max(0, a)) * stepA];
      for (let a = 0; a < lenA; a++) {
        dst[base + a * stepA] = acc / (2 * r + 1);
        acc += src[base + Math.min(lenA - 1, a + r + 1) * stepA] - src[base + Math.max(0, a - r) * stepA];
      }
    }
  };
  pass(lum, tmp, 1, w, w, h); pass(tmp, out, w, 1, h, w);
  return out;
}

function makePrint(img) {
  const canvas = document.createElement('canvas'); canvas.width = VIEW.w; canvas.height = VIEW.h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, -VIEW.x, -VIEW.y);
  const data = g.getImageData(0, 0, VIEW.w, VIEW.h); const px = data.data; const n = VIEW.w * VIEW.h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) lum[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
  const soft = blurLum(lum, VIEW.w, VIEW.h, 2);
  const band = new Uint8Array(n); const edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) band[i] = Math.min(BANDS - 1, Math.floor(Math.pow(soft[i], 0.85) * BANDS));
  for (let i = 0; i < n - VIEW.w - 1; i++) edge[i] = band[i] !== band[i + 1] || band[i] !== band[i + VIEW.w] ? 1 : 0;
  return { canvas, g, data, band, edge };
}

function paintPrint(print, tones) {
  const px = print.data.data;
  for (let i = 0; i < print.band.length; i++) {
    const c = print.edge[i] ? tones.line : tones.ramp[print.band[i]]; const o = i * 4;
    px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
  }
  print.g.putImageData(print.data, 0, 0);
}

/* ------------------------------------------------------------------ DOM */
function build(stage, ctx, id) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxlq-wrap';
  const href = new URL(PHOTO, ctx.base).href;
  wrap.innerHTML = `
    <div class="fxlq-frame" role="img" aria-label="Portrait of a woman. A liquid blob follows the pointer and shows a contour print of the same portrait.">
      <svg viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" aria-hidden="true"><image href="${href}" x="0" y="0" width="${PHOTO_SIZE.w}" height="${PHOTO_SIZE.h}"/></svg>
      <canvas></canvas>
    </div>
    <p class="fxlq-tag"><b>Liquid layer</b>Contour print (sample)</p>
    <button class="fxlq-toggle" type="button" aria-pressed="false" aria-label="Flood the picture with the liquid layer"><i></i>Liquid</button>`;
  stage.append(style, wrap);
  return {
    style, wrap, href,
    frame: wrap.querySelector('.fxlq-frame'),
    svg: wrap.querySelector('.fxlq-frame svg'),
    canvas: wrap.querySelector('canvas'),
    toggle: wrap.querySelector('.fxlq-toggle'),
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

/* ------------------------------------------------------------------ the renderer: a metaball field -> alpha -> print inside */
/* Each circle adds r^2/d^2 to a field; the blob is where the field passes 1, so nearby circles melt into one shape.
 * A moving sine ripple scales the field so the edge wobbles like liquid. The field is computed on a coarse grid and
 * smoothed up, which keeps the edge soft and round (a blurred + thresholded bitmap gives polygon edges in Chrome). */
function createRenderer(el) {
  const out = el.canvas.getContext('2d');
  const gw = Math.ceil(VIEW.w / GRID); const gh = Math.ceil(VIEW.h / GRID);
  const field = document.createElement('canvas'); field.width = gw; field.height = gh;
  const fg = field.getContext('2d'); const img = fg.createImageData(gw, gh);
  let scale = 1; let print = null; let tint = '#000000';
  const resize = () => {
    const r = el.frame.getBoundingClientRect(); const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    el.canvas.width = Math.max(1, Math.round(r.width * dpr)); el.canvas.height = Math.max(1, Math.round(r.height * dpr));
    scale = el.canvas.width / VIEW.w;
  };
  const fill = (circles, t, size) => {
    const ripple = RIPPLE / Math.max(1, size); const edge = EDGE_K * Math.max(1, size);
    const a = img.data; a.fill(0);
    const live = circles.filter((c) => c[2] > 0.5).map(([x, y, r]) => [x, y, r * r, r * REACH]);
    const x0 = Math.min(...live.map((c) => c[0] - c[3])); const x1 = Math.max(...live.map((c) => c[0] + c[3]));
    const y0 = Math.min(...live.map((c) => c[1] - c[3])); const y1 = Math.max(...live.map((c) => c[1] + c[3]));
    const i0 = Math.max(0, Math.floor((x0 - VIEW.x) / GRID)); const i1 = Math.min(gw, Math.ceil((x1 - VIEW.x) / GRID));
    const j0 = Math.max(0, Math.floor((y0 - VIEW.y) / GRID)); const j1 = Math.min(gh, Math.ceil((y1 - VIEW.y) / GRID));
    for (let j = j0; j < j1; j++) {
      const y = VIEW.y + (j + 0.5) * GRID;
      for (let i = i0; i < i1; i++) {
        const x = VIEW.x + (i + 0.5) * GRID; let f = 0;
        for (let c = 0; c < live.length; c++) { const dx = x - live[c][0]; const dy = y - live[c][1]; f += live[c][2] / (dx * dx + dy * dy + 1); }
        f *= 1 + ripple * (Math.sin(x * 0.043 + t) * Math.sin(y * 0.051 - t * 1.3) + 0.5 * Math.sin((x - y) * 0.09 + t * 2.1));
        const v = (f - 1) * edge + 0.5;
        a[(j * gw + i) * 4 + 3] = v <= 0 ? 0 : v >= 1 ? 255 : v * 255;
      }
    }
    fg.putImageData(img, 0, 0);
  };
  const render = (circles, t, size) => {
    out.setTransform(1, 0, 0, 1, 0, 0); out.clearRect(0, 0, el.canvas.width, el.canvas.height);
    if (!print || !circles.some((c) => c[2] > 0.5)) return;
    fill(circles, t, size);
    out.imageSmoothingEnabled = true; out.imageSmoothingQuality = 'high';
    out.drawImage(field, 0, 0, el.canvas.width, el.canvas.height);
    out.globalCompositeOperation = 'source-in';               /* a tint so the blob reads off the figure too */
    out.fillStyle = tint; out.fillRect(0, 0, el.canvas.width, el.canvas.height);
    out.globalCompositeOperation = 'source-atop';
    out.setTransform(scale, 0, 0, scale, -VIEW.x * scale, -VIEW.y * scale);
    out.drawImage(print, VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    out.globalCompositeOperation = 'source-over';
  };
  return { resize, render, setPrint: (c) => { print = c; }, setTint: (c) => { tint = c; } };
}

/* ------------------------------------------------------------------ the blob: a chain of trailing circles */
function createBlob(renderer) {
  const nodes = Array.from({ length: NODES }, (_, i) => ({ x: FACE.x, y: FACE.y, r: 0, phase: i * 0.9 }));
  const b = { nodes, tx: FACE.x, ty: FACE.y, size: 0, target: 0, melting: false, flood: false, clock: 0 };
  const radiusOf = (i) => b.size * BLOB_R * Math.max(0.25, 1 - i * TAPER);
  const draw = (still) => {
    const t = still ? 0 : b.clock * 0.001 * WOBBLE_HZ * Math.PI * 2;
    renderer.render(nodes.map((n) => [n.x, n.y, Math.max(0, n.r * (1 + (still ? 0 : WOBBLE * Math.sin(t + n.phase))))]), t, b.size);
  };
  const step = (dt) => {
    b.clock += dt;
    const k = (ms) => 1 - Math.exp(-dt / ms);
    const sizeMs = b.target > b.size ? (b.flood ? FLOOD_MS : GROW_MS) : (b.size > 1.5 ? DRAIN_MS : MELT_MS);
    b.size += (b.target - b.size) * k(sizeMs);
    if (b.target === 0 && b.size * BLOB_R < GONE_R) b.size = 0;
    nodes[0].x += (b.tx - nodes[0].x) * k(HEAD_MS); nodes[0].y += (b.ty - nodes[0].y) * k(HEAD_MS);
    for (let i = 1; i < NODES; i++) {
      const ms = CHAIN_MS * (1 + i * 0.35);
      nodes[i].x += (nodes[i - 1].x - nodes[i].x) * k(ms); nodes[i].y += (nodes[i - 1].y - nodes[i].y) * k(ms);
      if (b.melting) nodes[i].y += MELT_FALL * dt * (i / NODES);
    }
    nodes.forEach((n, i) => { n.r = radiusOf(i); });
    draw(b.flood);
    const moving = nodes.some((n, i) => (i ? Math.hypot(n.x - nodes[i - 1].x, n.y - nodes[i - 1].y) : Math.hypot(n.x - b.tx, n.y - b.ty)) > SETTLE_R);
    return { gone: b.target === 0 && b.size === 0, moving };
  };
  const snapTo = (x, y, size) => {
    b.tx = x; b.ty = y; b.size = size; b.target = size;
    nodes.forEach((n, i) => { n.x = x; n.y = y; n.r = radiusOf(i); });
    draw(true);
  };
  return { b, step, draw, snapTo };
}

async function loadPrint(el) {
  try { return makePrint(await loadImage(el.href)); } catch (err) {
    const p = document.createElement('p'); p.className = 'fxlq-fail';
    p.textContent = 'The portrait could not load, so the liquid layer is off.'; el.wrap.append(p);
    return null;
  }
}

/* ------------------------------------------------------------------ the loop: runs while the blob moves, stops when gone or settled */
function createLoop(ctx, run, blob) {
  const B = blob.b;
  const melt = () => { B.target = 0; B.melting = true; };
  const tick = (now) => {
    run.raf = 0;
    if (document.hidden) return;
    const dt = Math.min(48, now - (run.last || now)) * run.speed; run.last = now;
    ctx.frames.count++;
    const idle = (run.inside && now - run.lastMove > IDLE_MS / run.speed) || (run.holdUntil && now > run.holdUntil);
    if (run.intro) run.script(now);
    else if (!B.flood && idle) { run.holdUntil = 0; melt(); }
    const { gone, moving } = blob.step(dt);
    const resting = B.flood && Math.abs(B.target - B.size) < B.target * 0.002 && !moving;
    if (!gone && !resting) run.raf = requestAnimationFrame(tick);
  };
  const kick = () => { if (!run.raf && !document.hidden && !ctx.reduced) { run.last = 0; run.raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(run.raf); run.raf = 0; };
  return { kick, stop, melt };
}

/* ------------------------------------------------------------------ scripted paths: the intro swirl, the mini loop */
function createScript(ctx, run, blob, loop) {
  const B = blob.b;
  run.script = (now) => {
    const p = ((now - run.intro.t0) * run.speed) / run.intro.ms;
    const a = p * Math.PI * 2;
    if (ctx.mini) { B.tx = FACE.x + Math.sin(a) * 150; B.ty = FACE.y + 90 + Math.sin(a * 2) * 110; B.target = 1; B.melting = false; return; }
    if (p >= 1) { run.intro = null; run.holdUntil = now + IDLE_MS / run.speed; return; }   /* rest on the face, then melt */
    const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    B.tx = FACE.x - 190 + e * 210 + Math.sin(a) * 70 * (1 - p);
    B.ty = FACE.y + 40 - Math.sin(p * Math.PI) * 60 + Math.sin(a * 2) * 30 * (1 - p);
    B.target = 1; B.melting = false;
  };
  const start = () => {
    run.intro = { t0: performance.now(), ms: ctx.mini ? MINI_LOOP_MS : INTRO_MS };
    blob.snapTo(FACE.x - 190, FACE.y + 40, 0); B.target = 1; loop.kick();
  };
  return { start };
}

/* ------------------------------------------------------------------ pointer, touch and the keyboard toggle */
const FLOOD_GAIN = Math.hypot(...Array.from({ length: NODES }, (_, i) => Math.max(0.25, 1 - i * TAPER)));   /* coincident circles add up */

function bindInput(el, ctx, run, blob, loop) {
  const B = blob.b;
  const toView = (e) => {
    const r = el.svg.getBoundingClientRect();
    return [VIEW.x + ((e.clientX - r.left) / r.width) * VIEW.w, VIEW.y + ((e.clientY - r.top) / r.height) * VIEW.h];
  };
  const follow = (e) => {
    if (e.pointerType === 'touch' && !run.inside) return;
    const [x, y] = toView(e);
    run.intro = null; run.holdUntil = 0; run.inside = true; run.lastMove = performance.now();
    if (B.flood) return;
    if (ctx.reduced) { blob.snapTo(x, y, 1); return; }
    if (B.size * BLOB_R < 2) blob.snapTo(x, y, B.size);
    B.tx = x; B.ty = y; B.target = 1; B.melting = false;
    loop.kick();
  };
  const leave = (e) => {
    if (e && e.pointerType === 'touch' && e.type === 'pointerleave') return;
    run.inside = false;
    if (B.flood) return;
    if (ctx.reduced) { blob.snapTo(B.tx, B.ty, 0); return; }
    loop.melt(); loop.kick();
  };
  const down = (e) => { if (e.pointerType === 'touch') { run.inside = true; el.frame.setPointerCapture(e.pointerId); follow(e); } };
  const up = (e) => { if (e.pointerType === 'touch') leave(); };
  const onToggle = () => setFlood(el, ctx, run, blob, loop, !B.flood);
  const onVis = () => { if (!document.hidden) loop.kick(); };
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

function setFlood(el, ctx, run, blob, loop, on) {
  const B = blob.b;
  run.intro = null; run.holdUntil = 0; B.flood = on; B.melting = false;
  el.toggle.setAttribute('aria-pressed', String(on));
  el.toggle.setAttribute('aria-label', on ? 'Drain the liquid layer' : 'Flood the picture with the liquid layer');
  const size = on ? FLOOD.r / (BLOB_R * FLOOD_GAIN) : 0;
  if (ctx.reduced) { blob.snapTo(FLOOD.x, FLOOD.y, size); return; }
  if (on) { if (B.size * BLOB_R < 2) blob.snapTo(FLOOD.x, FLOOD.y, 0); B.tx = FLOOD.x; B.ty = FLOOD.y; }
  B.target = size; loop.kick();
}

/* ------------------------------------------------------------------ mount */
export async function mount(stage, ctx) {
  if (ctx.mini) stage.classList.add('fx-mini');
  const el = build(stage, ctx, `${++uid}`);
  const renderer = createRenderer(el); const blob = createBlob(renderer); const B = blob.b;
  const print = await loadPrint(el);
  if (print) renderer.setPrint(print.canvas);
  const setColors = (c) => {
    renderer.setTint(ctx.mix(c.bg, c.accent, TINT));
    if (print) { paintPrint(print, printTones(c, ctx.mix)); blob.draw(B.flood || ctx.reduced); }
  };
  setColors(ctx.colors);
  const ro = new ResizeObserver(() => { renderer.resize(); blob.draw(true); });
  ro.observe(el.frame); renderer.resize();
  const run = { speed: ctx.speed, raf: 0, last: 0, intro: null, inside: false, lastMove: 0, holdUntil: 0, script: null };
  const loop = createLoop(ctx, run, blob);
  const script = createScript(ctx, run, blob, loop);
  const unbind = bindInput(el, ctx, run, blob, loop);

  const play = () => {
    loop.stop(); run.intro = null; run.holdUntil = 0; B.flood = false; B.melting = false;
    el.toggle.setAttribute('aria-pressed', 'false');
    if (ctx.reduced) { blob.snapTo(FACE.x - 20, FACE.y + 10, 1); return; }   /* the still: a blob resting on the face */
    script.start();
  };
  play();

  return {
    replay: play,
    setSpeed: (v) => { run.speed = v; },
    setColors,
    state: () => ({
      ready: !!print, running: run.raf !== 0, intro: !!run.intro, flood: B.flood, melting: B.melting,
      revealed: B.size * BLOB_R > 1, size: +B.size.toFixed(3),
      head: { x: Math.round(B.nodes[0].x), y: Math.round(B.nodes[0].y) },
      tail: { x: Math.round(B.nodes[NODES - 1].x), y: Math.round(B.nodes[NODES - 1].y) },
      target: { x: Math.round(B.tx), y: Math.round(B.ty) },
    }),
    destroy: () => {
      loop.stop(); ro.disconnect(); unbind();
      el.canvas.width = el.canvas.height = 0;
      el.style.remove(); el.wrap.remove(); stage.classList.remove('fx-mini');
    },
  };
}
