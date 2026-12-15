/* fx/effects/liquid-gradient.js: a full-stage WebGL fragment shader. Domain-warped noise (fbm warped by fbm, twice)
 * runs through a banded colour ramp (ground, deep tone, a pale rim, accent) so the colours flow like thick liquid.
 * The pointer stirs the field: a lagged pointer pushes the warp along its velocity and swirls it locally.
 * Reel 2, #9 (the "We are a brand of collective creativity" site). Big HTML headline on top.
 * Constant loop: paused off screen, when the document is hidden, and a single still frame in reduced mode. */

const RES_SCALE = 0.5;          /* the field is soft, so render at half resolution and let the browser upscale */
const MINI_RES_SCALE = 0.35;
const MAX_DPR = 2;
const LAG_RATE = 2.2;           /* per second: how fast the lagged pointer catches the real one (low = thick) */
const VEL_DECAY = 1.6;          /* per second: how fast the stir velocity fades when the pointer rests */
const VEL_GAIN = 0.9;
const VEL_SMOOTH = 0.2;          /* per-frame blend toward the newest pointer velocity */
const STILL_TIME = 14.0;        /* the time the reduced-mode still frame is taken at */
const IDLE_FLOW = 1;            /* field time units per second at 1x speed */

const css = `
.fxlg-root { position: absolute; inset: 0; touch-action: pan-y; cursor: crosshair; }
.fxlg-root canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxlg-copy { position: absolute; inset: 0; display: grid; grid-template-rows: 1fr auto; padding: 6cqmin 6cqw; pointer-events: none; color: var(--fx-ink); }
.fxlg-head { align-self: center; margin: 0; font: 500 clamp(22px, 7.4cqw, 104px)/1.02 'Plus Jakarta Sans', system-ui, sans-serif; letter-spacing: -.035em; text-shadow: 0 0 .6em color-mix(in srgb, var(--fx-bg) 35%, transparent); }
.fxlg-head span { display: block; }
.fxlg-head span:nth-child(1) { padding-left: 8cqw; }
.fxlg-head span:nth-child(2) { padding-left: 24cqw; }
.fxlg-head span:nth-child(3) { padding-left: 16cqw; }
.fxlg-meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3cqw; margin: 0; padding: 0; list-style: none; font: 500 clamp(10px, 1.1cqw, 13px)/1.35 'Geist Mono', ui-monospace, monospace; }
.fxlg-meta small { display: block; opacity: .72; font-weight: 400; }
.fxlg-fallback { position: absolute; inset: 0; background:
  radial-gradient(60% 70% at 18% 30%, var(--fx-bg) 0 38%, transparent 62%),
  radial-gradient(55% 60% at 82% 72%, var(--fx-accent) 0 30%, transparent 70%),
  linear-gradient(120deg, var(--fx-soft), var(--fx-accent)); }
.fxlg-note { position: absolute; left: 6cqw; top: 5cqmin; margin: 0; font: 500 clamp(10px, 1.2cqw, 13px)/1.3 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); }
@container (max-aspect-ratio: 1/1) {
  .fxlg-head { font-size: clamp(22px, 11.5cqw, 72px); }
  .fxlg-head span:nth-child(1) { padding-left: 0; } .fxlg-head span:nth-child(2) { padding-left: 10cqw; } .fxlg-head span:nth-child(3) { padding-left: 5cqw; }
  .fxlg-meta { grid-template-columns: 1fr; gap: 1.4cqh; }
}
.fx-mini .fxlg-meta { display: none; }
.fx-mini .fxlg-head { font-size: 9.5cqw; }
`;

const VERT = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform vec2 uVel;
uniform vec3 uBg, uDeep, uRim, uSoft, uAccent;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = r * p * 2.02 + 3.1; a *= 0.5; }
  return v;
}
void main() {
  float asp = uRes.x / uRes.y;
  vec2 k = vec2(max(asp, 1.0), max(1.0 / asp, 1.0));
  vec2 p = (vUv - 0.5) * k * 0.9;
  vec2 m = (uMouse - 0.5) * k * 0.9;
  vec2 d = p - m;
  float g = exp(-dot(d, d) * 6.0);
  p -= uVel * g * 0.55;                          /* drag the liquid along the pointer's path */
  p += vec2(-d.y, d.x) * g * length(uVel) * 0.8; /* and curl it around the pointer */
  float t = uTime * 0.05;
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t * 0.8));
  vec2 r = vec2(fbm(p + 1.3 * q + vec2(1.7, 9.2) + t * 1.2), fbm(p + 1.3 * q + vec2(8.3, 2.8) - t));
  float f = smoothstep(0.2, 0.47, fbm(p + 1.3 * r));
  vec3 warm = mix(uAccent, uSoft, smoothstep(0.3, 0.55, q.x) * 0.5);
  vec3 c = uBg;
  c = mix(c, uDeep, smoothstep(0.2, 0.44, f));
  c = mix(c, uRim, smoothstep(0.42, 0.5, f) * (1.0 - smoothstep(0.52, 0.62, f)));
  c = mix(c, warm, smoothstep(0.5, 0.64, f));
  c += (hash(vUv * uRes + fract(uTime)) - 0.5) * 0.02; /* grain to stop banding */
  gl_FragColor = vec4(c, 1.0);
}
`;

const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.replace('#', '').padEnd(6, '0').slice(i - 1, i + 1), 16) / 255);

function palette(c, mix) {
  const deep = mix(c.bg, c.ink, c.dark ? 0.3 : 0.62);
  return { bg: c.bg, deep, rim: mix(deep, c.dark ? c.ink : c.bg, 0.6), soft: c.soft, accent: c.accent };
}

function buildDom(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxlg-root';
  root.innerHTML = `
    <div class="fxlg-copy">
      <h2 class="fxlg-head"><span>Colour that</span><span>moves with</span><span>your hand</span></h2>
      <ul class="fxlg-meta">
        <li>Made anywhere<small>for every screen</small></li>
        <li>Design-led<small>studio (sample)</small></li>
        <li>Brand, digital<small>and motion</small></li>
      </ul>
    </div>`;
  if (ctx.mini) stage.classList.add('fx-mini');
  stage.append(style, root);
  return { style, root };
}

function showFallback(root, reason) {
  const f = document.createElement('div'); f.className = 'fxlg-fallback';
  const n = document.createElement('p'); n.className = 'fxlg-note'; n.textContent = reason;
  root.prepend(f); root.append(n);
}

function makeRenderer(THREE, ctx) {
  if (ctx.options.forceFallback) throw new Error('forced');
  const r = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!r.getContext()) throw new Error('no context');
  return r;
}

export async function mount(stage, ctx) {
  const { style, root } = buildDom(stage, ctx);
  let THREE; let renderer;
  try { THREE = await ctx.need('three'); renderer = makeRenderer(THREE, ctx); }
  catch {
    showFallback(root, 'WebGL is not available here, so this is a still of the liquid gradient.');
    return { replay() {}, setSpeed() {}, setColors() {}, state: () => ({ webgl: false, running: false }),
      destroy() { style.remove(); root.remove(); stage.classList.remove('fx-mini'); } };
  }
  return run(stage, ctx, THREE, renderer, { style, root });
}

function run(stage, ctx, THREE, renderer, dom) {
  const scale = ctx.mini ? MINI_RES_SCALE : RES_SCALE;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR) * scale);
  dom.root.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const pal = palette(ctx.colors, ctx.mix);
  const uniforms = {
    uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: ctx.reduced ? STILL_TIME : 0 },
    uMouse: { value: new THREE.Vector2(0.62, 0.42) }, uVel: { value: new THREE.Vector2(0, 0) },
    uBg: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Vector3() }, uRim: { value: new THREE.Vector3() },
    uSoft: { value: new THREE.Vector3() }, uAccent: { value: new THREE.Vector3() },
  };
  const applyPalette = (p) => ['bg', 'deep', 'rim', 'soft', 'accent'].forEach((k) => uniforms[`u${k[0].toUpperCase()}${k.slice(1)}`].value.set(...hexRgb(p[k])));
  applyPalette(pal);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, depthTest: false, depthWrite: false });
  scene.add(new THREE.Mesh(geo, mat));

  const s = { speed: ctx.speed, raf: 0, last: 0, visible: true, target: new THREE.Vector2(0.62, 0.42), prev: new THREE.Vector2(0.62, 0.42), tmp: new THREE.Vector2(), destroyed: false };

  const draw = () => { renderer.render(scene, camera); ctx.frames.count++; };
  const resize = () => {
    const w = Math.max(1, stage.clientWidth); const h = Math.max(1, stage.clientHeight);
    renderer.setSize(w, h, false); uniforms.uRes.value.set(w, h);
    if (!s.raf) draw();
  };

  const step = (now) => {
    const dt = Math.min(0.05, (now - (s.last || now)) / 1000); s.last = now;
    uniforms.uTime.value += dt * IDLE_FLOW * s.speed;
    const m = uniforms.uMouse.value;
    s.prev.copy(m);
    m.lerp(s.target, 1 - Math.exp(-dt * LAG_RATE * s.speed));
    const v = uniforms.uVel.value;
    if (dt > 0) v.lerp(s.tmp.subVectors(m, s.prev).multiplyScalar(VEL_GAIN / dt), VEL_SMOOTH);
    v.multiplyScalar(Math.exp(-dt * VEL_DECAY));
    draw();
    s.raf = requestAnimationFrame(step);
  };
  const canRun = () => !ctx.reduced && s.visible && !document.hidden && !s.destroyed;
  const start = () => { if (s.raf || !canRun()) return; s.last = 0; s.raf = requestAnimationFrame(step); };
  const stop = () => { cancelAnimationFrame(s.raf); s.raf = 0; };
  const sync = () => (canRun() ? start() : stop());

  const onMove = (e) => {
    const r = stage.getBoundingClientRect();
    s.target.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
    if (ctx.reduced) { uniforms.uMouse.value.copy(s.target); draw(); }   /* no motion: jump to where the pointer is */
  };
  dom.root.addEventListener('pointermove', onMove);
  dom.root.addEventListener('pointerdown', onMove);
  const ro = new ResizeObserver(resize); ro.observe(stage);
  const io = new IntersectionObserver((en) => { s.visible = en[0].isIntersecting; sync(); });
  io.observe(stage);
  document.addEventListener('visibilitychange', sync);
  resize(); sync();

  return {
    replay() { uniforms.uTime.value = ctx.reduced ? STILL_TIME : 0; uniforms.uVel.value.set(0, 0); if (!s.raf) draw(); },
    setSpeed(v) { s.speed = v; },
    setColors(c) { applyPalette(palette(c, ctx.mix)); if (!s.raf) draw(); },
    state: () => ({ webgl: true, running: s.raf !== 0, time: +uniforms.uTime.value.toFixed(3),
      mouse: [+uniforms.uMouse.value.x.toFixed(3), +uniforms.uMouse.value.y.toFixed(3)], target: [s.target.x, s.target.y] }),
    destroy() {
      s.destroyed = true; stop(); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      dom.root.removeEventListener('pointermove', onMove); dom.root.removeEventListener('pointerdown', onMove);
      geo.dispose(); mat.dispose();
      renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss();
      dom.style.remove(); dom.root.remove(); stage.classList.remove('fx-mini');
    },
  };
}
