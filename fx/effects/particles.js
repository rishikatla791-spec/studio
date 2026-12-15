/* fx/effects/particles.js: a big word built from thousands of small particles (reel 1, #5: "For backgrounds", the BAM! word).
 * The word is drawn offscreen, sampled into particle homes, and each particle springs home. The pointer (or a touch drag)
 * pushes particles away and they spring back; a faint ghost of the word sits behind them. Idle drift fades out, every
 * particle settles, and the rAF loop stops. ctx.options.text sets the word. */

const TAU = Math.PI * 2;
const DPR_CAP = 2;
const TARGET = { full: 3400, phone: 1700, mini: 900 };   /* particle counts */
const TEXT_W = 0.86;            /* the word fills this share of the stage width */
const TEXT_H = 0.56;            /* ...or this share of its height, whichever is smaller */
const SPRING = [0.035, 0.075];  /* per-particle spring range: varied so the word arrives organically */
const DAMP = 0.84;              /* velocity kept per 60fps frame */
const PUSH = 9;                 /* pointer push strength */
const RADIUS = 0.13;            /* pointer radius as a share of min(stage w, h) */
const DRIFT = 1.1;              /* idle drift amplitude in px */
const DRIFT_FADE = 1400;        /* ms for the drift to fade after the last movement */
const REST = 0.04;              /* px: closer than this to home and slower than this counts as settled */
const ACCENT_SHARE = 0.035;     /* share of particles in the accent */
const BOKEH_SHARE = 0.09;       /* share of soft, out-of-focus particles */
const MINI_SWEEP = 3200;        /* ms per automated pointer pass in a mini card */

const css = `
.fxpt-canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair; }
.fxpt-tag { position: absolute; left: 4cqw; top: 4cqh; margin: 0; font: 500 clamp(9px, 1.2cqw, 13px)/1 'Geist Mono', ui-monospace, monospace; letter-spacing: .28em; text-transform: uppercase; color: var(--fx-muted); pointer-events: none; }
.fxpt-btn { position: absolute; right: 3cqw; bottom: 3cqh; min-width: 44px; min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; background: var(--fx-accent); color: var(--fx-on-accent); font: 500 13px/1 'Geist Mono', ui-monospace, monospace; cursor: pointer; transition: transform 150ms cubic-bezier(.2,.7,.2,1); }
.fxpt-btn:active { transform: scale(.96); }
.fxpt-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
`;

/* ------------------------------------------------------------------ sampling the word */
async function fontReady() {
  try { await Promise.race([document.fonts.load('700 100px "Bricolage Grotesque"'), new Promise((r) => setTimeout(r, 1200))]); } catch { /* fall back to the system font */ }
}
const FONT = (px) => `700 ${px}px "Bricolage Grotesque", system-ui, sans-serif`;

function fitText(g, text, w, h) {
  g.font = FONT(100);
  const m = g.measureText(text);
  return Math.max(10, Math.min(h * TEXT_H / 0.74, (w * TEXT_W) / (m.width / 100)));
}

/* returns the inside pixels of the word on a w x h grid, as [x, y] pairs, plus the font size */
function sampleWord(text, w, h, target) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  const size = fitText(g, text, w, h);
  g.font = FONT(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
  g.fillText(text, w / 2, h / 2 + size * 0.04);
  const data = g.getImageData(0, 0, w, h).data;
  let filled = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 128) filled++;
  const gap = Math.max(2, Math.sqrt(filled / target));
  const pts = [];
  for (let y = gap / 2; y < h; y += gap) {
    for (let x = gap / 2; x < w; x += gap) {
      const jx = x + (Math.random() - 0.5) * gap; const jy = y + (Math.random() - 0.5) * gap;
      const i = ((Math.round(jy) * w + Math.round(jx)) * 4) + 3;
      if (data[i] > 128) pts.push([jx, jy]);
    }
  }
  return { pts, size };
}

function makeParticles(pts, w, h, scatter, size) {
  const scale = Math.max(0.65, Math.min(1.15, Math.sqrt(size / 420)));   /* smaller dots on a smaller word */
  return pts.map(([hx, hy]) => {
    const roll = Math.random();
    const kind = roll < ACCENT_SHARE ? 2 : roll < ACCENT_SHARE + BOKEH_SHARE ? 1 : 0;
    const r = (kind === 1 ? 2.2 + Math.random() * 2.8 : 0.5 + Math.random() ** 2 * 2.1) * scale;
    const x = scatter ? Math.random() * w : hx; const y = scatter ? Math.random() * h : hy;
    return { hx, hy, x, y, vx: 0, vy: 0, r, kind, k: SPRING[0] + Math.random() * (SPRING[1] - SPRING[0]), ph: Math.random() * TAU };
  });
}

/* ------------------------------------------------------------------ drawing */
function makeSprite(color, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, color); grad.addColorStop(0.45, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  return c;
}

function makeGhost(text, size, w, h, dpr, colors, mix) {
  const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  g.font = FONT(size); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = mix(colors.bg, colors.ink, colors.dark ? 0.07 : 0.05);
  g.fillText(text, w / 2, h / 2 + size * 0.04);
  return c;
}

function drawFrame(s) {
  const { g, w, h, dpr, parts, look } = s;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  if (look.ghost) g.drawImage(look.ghost, 0, 0, w, h);
  g.globalAlpha = 0.55;
  for (const p of parts) if (p.kind === 1) g.drawImage(look.bokeh, p.x - p.r * 1.6, p.y - p.r * 1.6, p.r * 3.2, p.r * 3.2);
  g.globalAlpha = 1;
  [[0, look.ink], [2, look.accent]].forEach(([kind, color]) => {
    g.fillStyle = color; g.beginPath();
    for (const p of parts) if (p.kind === kind) { g.moveTo(p.x + p.r, p.y); g.arc(p.x, p.y, p.r, 0, TAU); }
    g.fill();
  });
}

/* ------------------------------------------------------------------ physics: returns true while anything still moves */
function step(s, dtMs, now) {
  const f = Math.min(2.5, dtMs / 16.667) * s.speed;
  const damp = DAMP ** f;
  const drift = DRIFT * s.energy;
  const { px, py, on } = s.pointer;
  const R = RADIUS * Math.min(s.w, s.h); const R2 = R * R;
  let moving = false;
  for (const p of s.parts) {
    const tx = p.hx + (drift ? Math.sin(now * 0.0011 + p.ph) * drift : 0);
    const ty = p.hy + (drift ? Math.cos(now * 0.0013 + p.ph * 1.3) * drift : 0);
    p.vx += (tx - p.x) * p.k * f; p.vy += (ty - p.y) * p.k * f;
    if (on) {
      const dx = p.x - px; const dy = p.y - py; const d2 = dx * dx + dy * dy;
      if (d2 < R2 && d2 > 0.01) { const d = Math.sqrt(d2); const q = (1 - d / R) ** 2 * PUSH * f; p.vx += (dx / d) * q; p.vy += (dy / d) * q; }
    }
    p.vx *= damp; p.vy *= damp; p.x += p.vx * f; p.y += p.vy * f;
    if (!moving && (Math.abs(p.vx) + Math.abs(p.vy) > REST || Math.abs(p.x - p.hx) + Math.abs(p.y - p.hy) > REST)) moving = true;
  }
  return moving;
}

function snapHome(s) { for (const p of s.parts) { p.x = p.hx; p.y = p.hy; p.vx = 0; p.vy = 0; } }

/* ------------------------------------------------------------------ the loop */
function makeLoop(s, ctx) {
  let raf = 0; let last = 0;
  const tick = (now) => {
    raf = 0;
    ctx.frames.count++;
    const dt = last ? now - last : 16.667; last = now;
    if (s.mini) miniPointer(s, now);
    const idleFor = now - s.lastMove;
    s.energy = s.pointer.on || s.mini ? 1 : Math.max(0, 1 - idleFor / DRIFT_FADE);
    const moving = step(s, dt, now);
    if (!moving && s.energy === 0 && !s.pointer.on && !s.mini) { snapHome(s); drawFrame(s); s.running = false; last = 0; return; }
    drawFrame(s);
    if (document.hidden) { s.running = false; last = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  return {
    wake() { if (ctx.reduced || raf || document.hidden || !s.parts.length) return; s.running = true; last = 0; raf = requestAnimationFrame(tick); },
    stop() { cancelAnimationFrame(raf); raf = 0; s.running = false; last = 0; },
  };
}

/* a mini card has no visitor pointer: an automated one sweeps through the word */
function miniPointer(s, now) {
  const t = ((now - s.t0) % MINI_SWEEP) / MINI_SWEEP;
  s.pointer.on = t > 0.25 && t < 0.85;
  const u = (t - 0.25) / 0.6;
  s.pointer.px = s.w * (0.1 + 0.8 * u); s.pointer.py = s.h * (0.5 + Math.sin(u * TAU) * 0.16);
}

/* ------------------------------------------------------------------ input */
function wireInput(canvas, s, loop, ctx) {
  const toLocal = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const move = (e) => {
    if (ctx.reduced || s.mini) return;
    if (e.pointerType !== 'mouse' && e.type === 'pointermove' && !s.down) return;   /* touch pushes only while dragging */
    [s.pointer.px, s.pointer.py] = toLocal(e); s.pointer.on = true; s.lastMove = performance.now(); loop.wake();
  };
  const down = (e) => { s.down = true; try { canvas.setPointerCapture(e.pointerId); } catch { /* not capturable */ } move(e); };
  const up = (e) => { s.down = false; if (e.pointerType !== 'mouse' || e.type !== 'pointerup') { s.pointer.on = false; s.lastMove = performance.now(); loop.wake(); } };
  const leave = () => { s.pointer.on = false; s.lastMove = performance.now(); loop.wake(); };
  const vis = () => { if (!document.hidden) loop.wake(); };
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', leave);
  document.addEventListener('visibilitychange', vis);
  return () => {
    canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('pointerleave', leave);
    document.removeEventListener('visibilitychange', vis);
  };
}

/* the keyboard way in: a burst from the middle of the word */
function scatterBurst(s) {
  const cx = s.w / 2; const cy = s.h / 2;
  for (const p of s.parts) {
    const dx = p.x - cx; const dy = p.y - cy; const d = Math.hypot(dx, dy) || 1;
    const q = 6 + Math.random() * 10;
    p.vx += (dx / d) * q; p.vy += (dy / d) * q;
  }
  s.lastMove = performance.now();
}

/* ------------------------------------------------------------------ build */
function buildDom(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const canvas = document.createElement('canvas'); canvas.className = 'fxpt-canvas';
  canvas.setAttribute('role', 'img');
  const els = [style, canvas];
  let btn = null;
  if (!ctx.mini) {
    const tag = document.createElement('p'); tag.className = 'fxpt-tag'; tag.textContent = 'Designed. Coded. Delivered.'; tag.setAttribute('aria-hidden', 'true');
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'fxpt-btn'; btn.textContent = 'Scatter';
    btn.setAttribute('aria-label', 'Scatter the particles and let them spring back');
    els.push(tag, btn);
  }
  stage.append(...els);
  return { els, canvas, btn };
}

function makeLook(s, colors, mix) {
  const bokehColor = mix(colors.bg, colors.ink, colors.dark ? 0.45 : 0.4);
  return {
    ink: colors.ink, accent: colors.accent,
    bokeh: makeSprite(bokehColor, 32),
    ghost: s.size ? makeGhost(s.text, s.size, s.w, s.h, s.dpr, colors, mix) : null,
  };
}

function layout(s, canvas, stage, ctx, scatter) {
  const r = stage.getBoundingClientRect();
  s.w = Math.max(1, Math.round(r.width)); s.h = Math.max(1, Math.round(r.height));
  s.dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
  canvas.width = Math.round(s.w * s.dpr); canvas.height = Math.round(s.h * s.dpr);
  const target = ctx.mini ? TARGET.mini : s.w < 600 ? TARGET.phone : TARGET.full;
  const { pts, size } = sampleWord(s.text, s.w, s.h, target);
  s.size = size;
  s.parts = makeParticles(pts, s.w, s.h, scatter, size);
  s.look = makeLook(s, s.colors, ctx.mix);
}

export async function mount(stage, ctx) {
  const { els, canvas, btn } = buildDom(stage, ctx);
  const text = String(ctx.options.text || 'BAM!').slice(0, 24);
  canvas.setAttribute('aria-label', `The word ${text}, drawn in particles that move away from the pointer`);
  const s = { text, colors: ctx.colors, speed: ctx.speed, mini: ctx.mini, parts: [], pointer: { px: 0, py: 0, on: false }, energy: 1, lastMove: 0, running: false, down: false, t0: performance.now() };
  s.g = canvas.getContext('2d');
  await fontReady();
  const loop = makeLoop(s, ctx);

  const play = () => {
    loop.stop();
    layout(s, canvas, stage, ctx, !ctx.reduced);
    s.t0 = performance.now(); s.lastMove = s.t0; s.energy = 1;
    if (ctx.reduced) { snapHome(s); drawFrame(s); return; }
    loop.wake();
  };
  play();

  const unwire = wireInput(canvas, s, loop, ctx);
  if (btn) btn.addEventListener('click', () => { if (ctx.reduced) return; scatterBurst(s); loop.wake(); });
  let resizeTimer = 0; let firstResize = true;
  const ro = new ResizeObserver(() => {
    if (firstResize) { firstResize = false; return; }
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { loop.stop(); layout(s, canvas, stage, ctx, false); drawFrame(s); loop.wake(); }, 150);
  });
  ro.observe(stage);

  return {
    replay: play,
    setSpeed: (v) => { s.speed = v; },
    setColors: (c) => { s.colors = c; s.look = makeLook(s, c, ctx.mix); if (!s.running) drawFrame(s); },
    state: () => {
      let maxOff = 0;
      for (const p of s.parts) maxOff = Math.max(maxOff, Math.abs(p.x - p.hx) + Math.abs(p.y - p.hy));
      return { text: s.text, count: s.parts.length, running: s.running, settled: !s.running && maxOff < REST, maxOffset: Math.round(maxOff * 10) / 10, pointer: s.pointer.on };
    },
    destroy: () => { loop.stop(); unwire(); ro.disconnect(); clearTimeout(resizeTimer); els.forEach((e) => e.remove()); s.parts = []; },
  };
}
