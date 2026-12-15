/* fx/effects/walk-in-showroom.js: a flat page ("Discover what's possible." on a grainy ground) dissolves, through a
 * noise-dissolve shader with smoky edges that opens from the middle, into a 3D warehouse: concrete floor and walls,
 * steel columns, a roof of skylights throwing hard shafts of light, and a framed artwork on the far wall. Scrolling on
 * walks the camera to that wall (reel 2, #4, truestaging). The page is drawn to a canvas texture and composited over the
 * scene in a second pass. Render on demand: the loop runs only while the eased progress catches up with the scroll. */

const MAX_DPR = 2;
const HALL_W = 24;               /* x from -12 to 12 */
const HALL_H = 10;
const HALL_FAR = -48;            /* the back wall */
const COL_X = 8.5;
const COL_STEP = 8;
const SKY_STEP = 4;              /* roof bays along z: a slab then a skylight */
const SKY_GAP = 1.3;
const START_Z = 9;
const END_Z = HALL_FAR + 8.5;
const EYE_Y = 1.75;
const ART = { w: 3.4, h: 4.25, y: 3.1 };
const DISSOLVE_END = 0.42;       /* scroll progress at which the page is fully gone */
const WALK_START = 0.3;
const SMOOTH = 3.6;              /* per second: how fast the view catches up with the scroll */
const DONE_EPS = 0.0004;
const MINI_RATE = 0.07;          /* mini mode: cycles per second at 1x */
const MAX_DT = 0.1;
const ART_SRC = 'photos/13-ivory-suit.webp';
const SIDE_SRC = 'photos/24-men-lineup.webp';

const css = `
.fxws-root { position: absolute; inset: 0; }
.fxws-view { position: absolute; inset: 0; }
.fxws-view canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxws-root .fx-scroller { z-index: 2; }
.fxws-root .fx-scroller:focus-visible { outline-offset: -4px; }
.fxws-track { height: 460%; }
.fxws-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.fxws-hint { position: absolute; right: 3cqw; bottom: 3cqmin; z-index: 3; margin: 0; padding: 8px 12px; border-radius: 999px; font: 500 clamp(9px, 1cqw, 12px)/1 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); background: color-mix(in srgb, var(--fx-bg) 70%, transparent); pointer-events: none; transition: opacity calc(200ms / var(--fx-speed, 1)); }
.fxws-bar { position: absolute; left: 0; bottom: 0; z-index: 3; height: 2px; width: 100%; background: var(--fx-accent); transform-origin: left; transform: scaleX(var(--p, 0)); pointer-events: none; }
.fxws-fallback { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: 3cqh; background: var(--fx-bg); }
.fxws-fallback h2 { margin: 0; font: 400 clamp(26px, 8cqw, 110px)/1 'Palatino Linotype', 'Book Antiqua', Georgia, serif; letter-spacing: -.04em; color: var(--fx-ink); }
.fxws-fallback span { padding: 8px 16px; border-radius: 999px; background: var(--fx-accent); color: var(--fx-on-accent); font: 500 12px/1 'Geist Mono', ui-monospace, monospace; }
.fxws-note { position: absolute; left: 4cqw; top: 4cqmin; margin: 0; font: 500 clamp(10px, 1.2cqw, 13px)/1.3 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); }
.fx-reduced .fxws-hint { transition: none; }
.fx-mini .fxws-hint, .fx-mini .fxws-bar, .fx-mini .fx-scroller { display: none; }
`;

const OVERLAY_VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const OVERLAY_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uPage; uniform sampler2D uHead;
uniform float uP; uniform float uHeadA; uniform vec2 uRes; uniform vec3 uSmoke;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
void main() {
  vec2 k = vec2(uRes.x / uRes.y, 1.0);
  vec2 q = (vUv - 0.5) * k;
  float n = fbm(q * 3.2 + 4.0);
  float field = n * 0.75 + length(q * vec2(0.75, 1.25)) * 0.8;   /* low in the middle, so holes open there first */
  float th = uP * 1.5 + 0.04;
  float keep = smoothstep(th - 0.015, th + 0.015, field);
  float smoke = smoothstep(th + 0.2, th, field) * keep;          /* dark cloudy rim just outside each hole */
  vec3 col = mix(texture2D(uPage, vUv).rgb, uSmoke, smoke * 0.9);
  vec4 head = texture2D(uHead, vUv);
  float ha = head.a * uHeadA;
  float a = ha + keep * (1.0 - ha);                               /* the headline layer over the page layer */
  gl_FragColor = vec4((head.rgb * ha + col * keep * (1.0 - ha)) / max(a, 0.0001), a);
}
`;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

function buildDom(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxws-root';
  root.innerHTML = `
    <div class="fxws-view"></div>
    <h2 class="fxws-sr">Discover what's possible.</h2>
    <div class="fx-scroller" tabindex="0" aria-label="Walk-in showroom. Scroll to dissolve the page and walk into the warehouse."><div class="fxws-track"></div></div>
    <p class="fxws-hint" aria-hidden="true">Scroll to walk in</p>
    <div class="fxws-bar" aria-hidden="true"></div>`;
  if (ctx.mini) stage.classList.add('fx-mini');
  if (ctx.reduced) stage.classList.add('fx-reduced');
  stage.append(style, root);
  return { style, root, view: root.querySelector('.fxws-view'), scroller: root.querySelector('.fx-scroller'),
    hint: root.querySelector('.fxws-hint'), bar: root.querySelector('.fxws-bar') };
}

function cleanupDom(stage, dom) { dom.style.remove(); dom.root.remove(); stage.classList.remove('fx-mini', 'fx-reduced'); }

function showFallback(dom) {
  dom.view.innerHTML = `<div class="fxws-fallback" aria-hidden="true"><h2>Discover what's possible.</h2><span>See the space</span></div>
    <p class="fxws-note">WebGL is not available here, so the page stays flat and the warehouse cannot open.</p>`;
  dom.scroller.remove(); dom.hint.remove();
}

function makeRenderer(THREE, ctx) {
  if (ctx.options.forceFallback) throw new Error('forced');
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  if (!r.getContext()) throw new Error('no context');
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, ctx.mini ? 1 : MAX_DPR));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.autoClear = false;
  return r;
}

export async function mount(stage, ctx) {
  const dom = buildDom(stage, ctx);
  let THREE; let renderer;
  try { THREE = await ctx.need('three'); renderer = makeRenderer(THREE, ctx); }
  catch {
    showFallback(dom);
    return { replay() {}, setSpeed() {}, setColors() {}, state: () => ({ webgl: false, running: false }), destroy() { cleanupDom(stage, dom); } };
  }
  return run(stage, ctx, THREE, renderer, dom);
}

/* ------------------------------------------------------------------ procedural concrete */
function concreteCanvas(seed, kind) {
  const S = 512; const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d'); const rand = rng(seed);
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {                           /* soft blotches */
    const x = rand() * S; const y = rand() * S; const r = 30 + rand() * 120; const v = Math.round(150 + rand() * 90);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${v},${v},${v},.22)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const img = g.getImageData(0, 0, S, S); const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rand() - 0.5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(70,70,70,.35)'; g.lineWidth = 2;
  if (kind === 'wall') {                                   /* formwork panels and tie holes */
    g.strokeRect(1, 1, S - 2, S / 2 - 2); g.strokeRect(1, S / 2 + 1, S - 2, S / 2 - 2);
    g.fillStyle = 'rgba(40,40,40,.55)';
    [0.2, 0.5, 0.8].forEach((fx) => [0.25, 0.75].forEach((fy) => { g.beginPath(); g.arc(fx * S, fy * S, 5, 0, Math.PI * 2); g.fill(); }));
  } else { g.beginPath(); g.moveTo(0, S - 1); g.lineTo(S, S - 1); g.moveTo(S - 1, 0); g.lineTo(S - 1, S); g.stroke(); }
  return cv;
}

function concreteTexture(THREE, seed, kind, rx, ry) {
  const t = new THREE.CanvasTexture(concreteCanvas(seed, kind));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/* ------------------------------------------------------------------ the warehouse */
function addBox(THREE, parent, mat, w, h, d, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  return m;
}

function buildShell(THREE, hall, mats) {
  const len = -HALL_FAR + 14; const midZ = HALL_FAR / 2 + 7;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, len), mats.floor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, midZ); floor.receiveShadow = true; hall.add(floor);
  [-1, 1].forEach((sx) => addBox(THREE, hall, mats.wall, 0.4, HALL_H, len, sx * (HALL_W / 2 + 0.2), HALL_H / 2, midZ));
  addBox(THREE, hall, mats.backWall, HALL_W, HALL_H, 0.4, 0, HALL_H / 2, HALL_FAR - 0.2);
  for (let z = 4; z > HALL_FAR; z -= COL_STEP) {          /* steel columns and the frames they carry */
    [-1, 1].forEach((sx) => addBox(THREE, hall, mats.steel, 0.45, HALL_H, 0.45, sx * COL_X, HALL_H / 2, z));
    addBox(THREE, hall, mats.steel, HALL_W, 0.6, 0.35, 0, HALL_H - 0.6, z);
  }
  [-1, 1].forEach((sx) => addBox(THREE, hall, mats.steel, 0.35, 0.5, len, sx * COL_X, HALL_H - 0.6, midZ));
}

function buildRoof(THREE, hall, mats) {
  const len = -HALL_FAR + 14;
  for (let z = 7; z > HALL_FAR - 2; z -= SKY_STEP) {
    addBox(THREE, hall, mats.roof, HALL_W + 1, 0.3, SKY_STEP - SKY_GAP, 0, HALL_H + 0.15, z - (SKY_STEP - SKY_GAP) / 2);
    for (let x = -HALL_W / 2 + 2; x < HALL_W / 2; x += 2) addBox(THREE, hall, mats.steel, 0.12, 0.12, SKY_GAP, x, HALL_H, z - SKY_STEP + SKY_GAP / 2);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, SKY_GAP), mats.glass);
    glass.rotation.x = Math.PI / 2; glass.position.set(0, HALL_H + 0.25, z - SKY_STEP + SKY_GAP / 2); hall.add(glass);
  }
  for (let x = -HALL_W / 2 + 4; x < HALL_W / 2; x += 4) addBox(THREE, hall, mats.steel, 0.22, 0.4, len, x, HALL_H - 0.25, HALL_FAR / 2 + 7);
}

function buildArt(THREE, hall, mats, loader, ctx) {
  const frame = addBox(THREE, hall, mats.frame, ART.w + 0.3, ART.h + 0.3, 0.16, 0, ART.y, HALL_FAR + 0.08, false);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(ART.w, ART.h), mats.card); card.position.set(0, ART.y, HALL_FAR + 0.17); hall.add(card);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(ART.w, ART.h), mats.art); art.position.set(0, ART.y, HALL_FAR + 0.18); hall.add(art);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4 * 1.24), mats.side); side.position.set(3.4, 2.5, HALL_FAR + 1.6); side.rotation.y = -0.35; hall.add(side);
  const sideCard = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4 * 1.24), mats.card); sideCard.position.copy(side.position); sideCard.rotation.y = -0.35; sideCard.translateZ(-0.01); hall.add(sideCard);
  const textures = [];
  const load = (src, mat, onDone) => loader.load(ctx.base + src, (t) => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true; textures.push(t); onDone(); }, undefined, onDone);
  return { frame, textures, load };
}

function buildMaterials(THREE) {
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
  return {
    floor: std({ map: null }), wall: std({}), backWall: std({}), roof: std({}), steel: std({ roughness: 0.6, metalness: 0.25 }),
    frame: std({ roughness: 0.5 }), card: new THREE.MeshBasicMaterial({}), art: new THREE.MeshBasicMaterial({ transparent: true }),
    side: new THREE.MeshBasicMaterial({ transparent: true }), glass: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
  };
}

function hallPalette(c, mix) {
  return {
    fog: mix(c.bg, c.ink, c.dark ? 0.12 : 0.1),
    floor: mix(c.bg, c.ink, c.dark ? 0.5 : 0.3),
    wall: mix(c.bg, c.ink, c.dark ? 0.6 : 0.22),
    steel: mix(c.bg, c.dark ? '#000000' : c.ink, c.dark ? 0.2 : 0.55),
    sun: mix('#FFFFFF', c.accent, 0.1),
    sky: mix(c.bg, c.ink, c.dark ? 0.15 : 0.2),
    card: c.soft, frame: mix(c.bg, c.ink, c.dark ? 0.85 : 0.75),
    smoke: c.dark ? mix(c.bg, '#000000', 0.65) : mix(c.bg, c.ink, 0.55),
  };
}

/* ------------------------------------------------------------------ the flat page, drawn to canvases */
const SERIF = "'Palatino Linotype', 'Book Antiqua', 'Iowan Old Style', Georgia, serif";
const MONO = "'Geist Mono', ui-monospace, monospace";

function drawGrain(g, w, h, dark) {
  const n = document.createElement('canvas'); n.width = n.height = 128;
  const ng = n.getContext('2d'); const img = ng.createImageData(128, 128); const rand = rng(5);
  for (let i = 0; i < img.data.length; i += 4) { const v = rand() < 0.5 ? 0 : 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = rand() * (dark ? 30 : 22); }
  ng.putImageData(img, 0, 0);
  g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, w, h);
}

function drawBlueprint(g, w, h, color, u) {
  const vx = w / 2; const vy = h * 0.44; const bw = w * 0.16; const bh = h * 0.2;
  g.strokeStyle = color; g.lineWidth = Math.max(1, u * 0.9);
  g.strokeRect(vx - bw / 2, vy - bh / 2, bw, bh);
  [[0, 0], [w, 0], [0, h], [w, h]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x, y); g.lineTo(vx + Math.sign(x - vx) * bw / 2, vy + Math.sign(y - vy) * bh / 2); g.stroke(); });
  for (let i = 1; i <= 4; i++) {                       /* receding roof frames */
    const t = i / 5; const x0 = vx - bw / 2 - (vx - bw / 2) * t; const x1 = vx + bw / 2 + (w - vx - bw / 2) * t; const y0 = vy - bh / 2 - (vy - bh / 2) * t;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.moveTo(x0, y0); g.lineTo(x0, y0 + (h - y0) * 0.55); g.moveTo(x1, y0); g.lineTo(x1, y0 + (h - y0) * 0.55); g.stroke();
  }
}

function drawChrome(g, w, h, c, mix, u) {
  const pad = Math.max(16 * u, w * 0.03); const small = Math.max(9 * u, w * 0.0085);
  g.fillStyle = c.ink; g.font = `600 ${small * 1.15}px ${MONO}`; g.textBaseline = 'top';
  g.fillText('SHOWROOM', pad, pad);
  if (w > 600 * u) {
    g.font = `500 ${small}px ${MONO}`; g.textAlign = 'right'; g.fillStyle = mix(c.bg, c.ink, 0.7);
    g.fillText('ABOUT      GALLERY      CONTACT', w - pad - small * 13, pad + small * 0.1);
    g.strokeStyle = mix(c.bg, c.ink, 0.5); g.lineWidth = u; const pw = small * 11; const ph = small * 2.2;
    g.beginPath(); g.roundRect(w - pad - pw, pad - small * 0.5, pw, ph, ph / 2); g.stroke();
    g.textAlign = 'center'; g.fillStyle = c.ink; g.fillText('CASE STUDIES', w - pad - pw / 2, pad + small * 0.1);
  }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  if (w < 520 * u || h < 320 * u) return;               /* a card-sized stage keeps only the headline */
  const body = Math.max(11 * u, w * 0.0115); g.font = `500 ${body}px 'Plus Jakarta Sans', system-ui, sans-serif`; g.fillStyle = c.ink;
  ['A build and set partner for', 'brand spaces, live events', 'and showrooms. (sample)'].forEach((l, i) => g.fillText(l, pad, h - pad - body * 1.3 * (2 - i)));
  if (w > 600 * u) {
    g.font = `600 ${small}px ${MONO}`; g.fillText('CREATIVE AMBITION, BUILT FOR REAL', w * 0.5, h - pad - body * 1.25 * 3.2);
    g.font = `400 ${small * 1.05}px 'Plus Jakarta Sans', system-ui, sans-serif`; g.fillStyle = mix(c.bg, c.ink, 0.75);
    ['We turn bold ideas into rooms you can walk through,', 'from drawings and fabrication to the final', 'install. Placeholder copy for the demo. (sample)'].forEach((l, i) => g.fillText(l, w * 0.5, h - pad - small * 1.5 * (2 - i)));
  }
}

function drawHeadline(cv, w, h, c, u) {
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.clearRect(0, 0, w, h);
  const squeeze = 0.84; let size = Math.min(w * 0.092 / squeeze, h * 0.2);
  g.font = `400 ${size}px ${SERIF}`;
  const full = "Discover what's possible.";
  const lines = g.measureText(full).width * squeeze > w * 0.88 ? ['Discover', "what's possible."] : [full];
  if (lines.length > 1) { size = Math.min(size * 1.25, (w * 0.88) / (g.measureText(lines[1]).width / size) / squeeze); g.font = `400 ${size}px ${SERIF}`; }
  g.fillStyle = c.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  const cy = h * 0.44 - ((lines.length - 1) * size * 0.95) / 2;
  lines.forEach((l, i) => { g.save(); g.translate(w / 2, cy + i * size * 0.95); g.scale(squeeze, 1); g.fillText(l, 0, 0); g.restore(); });
  const btnY = cy + (lines.length - 1) * size * 0.95 + size * 0.75; const bs = Math.max(10 * u, size * 0.13); const bw = bs * 11; const bh = bs * 2.3;
  g.fillStyle = c.accent; g.beginPath(); g.roundRect(w / 2 - bw / 2, btnY, bw, bh, bh / 2); g.fill();
  g.fillStyle = c.onAccent; g.font = `600 ${bs}px ${MONO}`; g.fillText('SEE THE SPACE', w / 2, btnY + bh / 2);
}

function drawPage(page, head, w, h, c, mix, u) {
  page.width = w; page.height = h;
  const g = page.getContext('2d');
  g.fillStyle = c.bg; g.fillRect(0, 0, w, h);
  const vg = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.hypot(w, h) * 0.6);
  vg.addColorStop(0, mix(c.bg, c.dark ? c.ink : '#FFFFFF', c.dark ? 0.06 : 0.3)); vg.addColorStop(1, c.bg); g.fillStyle = vg; g.fillRect(0, 0, w, h);
  drawBlueprint(g, w, h, mix(c.bg, c.ink, c.dark ? 0.1 : 0.12), u);
  drawGrain(g, w, h, c.dark);
  drawChrome(g, w, h, c, mix, u);
  drawHeadline(head, w, h, c, u);
}

function buildOverlay(THREE) {
  const page = document.createElement('canvas'); const head = document.createElement('canvas');
  const pageTex = new THREE.CanvasTexture(page); const headTex = new THREE.CanvasTexture(head);
  [pageTex, headTex].forEach((t) => { t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; });
  const uniforms = { uPage: { value: pageTex }, uHead: { value: headTex }, uP: { value: 0 }, uHeadA: { value: 1 },
    uRes: { value: new THREE.Vector2(1, 1) }, uSmoke: { value: new THREE.Vector3() } };
  const mat = new THREE.ShaderMaterial({ vertexShader: OVERLAY_VERT, fragmentShader: OVERLAY_FRAG, uniforms, transparent: true, depthTest: false, depthWrite: false });
  const geo = new THREE.PlaneGeometry(2, 2);
  const scene = new THREE.Scene(); scene.add(new THREE.Mesh(geo, mat));
  return { page, head, pageTex, headTex, uniforms, mat, geo, scene, camera: new THREE.Camera() };
}

/* ------------------------------------------------------------------ scene, colours, camera */
function buildScene(THREE, ctx, onLoad) {
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x000000, 26, 95);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 140);
  const mats = buildMaterials(THREE);
  const tex = { floor: concreteTexture(THREE, 3, 'floor', 4, 10), wall: concreteTexture(THREE, 9, 'wall', 10, 2), back: concreteTexture(THREE, 9, 'wall', 4, 2) };
  mats.floor.map = tex.floor; mats.wall.map = tex.wall; mats.backWall.map = tex.back;
  const hall = new THREE.Group(); scene.add(hall);
  buildShell(THREE, hall, mats); buildRoof(THREE, hall, mats);
  const art = buildArt(THREE, hall, mats, new THREE.TextureLoader(), ctx);
  art.load(ART_SRC, mats.art, onLoad); art.load(SIDE_SRC, mats.side, onLoad);
  const sun = new THREE.DirectionalLight(0xffffff, 4.2);
  sun.position.set(9, 16, -14); sun.target.position.set(0, 0, -22); sun.castShadow = true;
  const sm = ctx.mini ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 90 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.6);
  const spot = new THREE.SpotLight(0xffffff, 70, 22, 0.42, 0.65, 2);
  spot.position.set(0, HALL_H - 1, HALL_FAR + 7); spot.target = art.frame;
  scene.add(sun, sun.target, hemi, spot);
  return { scene, camera, mats, tex, art, sun, hemi, spot, hall, overlay: buildOverlay(THREE), look: new THREE.Vector3() };
}

function applyColors(THREE, sc, c, mix) {
  const p = hallPalette(c, mix);
  sc.scene.background = new THREE.Color(p.fog); sc.scene.fog.color.set(p.fog);
  sc.mats.floor.color.set(p.floor); sc.mats.wall.color.set(p.wall); sc.mats.backWall.color.set(p.wall); sc.mats.roof.color.set(p.steel);
  sc.mats.steel.color.set(p.steel); sc.mats.frame.color.set(p.frame); sc.mats.card.color.set(p.card);
  sc.mats.glass.color.set(mix(p.sun, p.sky, 0.25));
  sc.sun.color.set(p.sun); sc.spot.color.set(p.sun); sc.hemi.color.set(p.sky); sc.hemi.groundColor.set(p.floor);
  sc.overlay.uniforms.uSmoke.value.set(...[1, 3, 5].map((i) => parseInt(p.smoke.slice(i, i + 2), 16) / 255));
}

function redrawPage(sc, w, h, c, mix, dpr) {
  const o = sc.overlay;
  drawPage(o.page, o.head, w, h, c, mix, dpr);
  o.pageTex.needsUpdate = true; o.headTex.needsUpdate = true;
  o.uniforms.uRes.value.set(w, h);
}

/* progress 0..1: the page dissolves first, then the camera walks to the far wall */
function poseView(sc, p) {
  const d = smooth(clamp01(p / DISSOLVE_END));
  const walk = smooth(clamp01((p - WALK_START) / (1 - WALK_START)));
  const o = sc.overlay.uniforms;
  o.uP.value = d; o.uHeadA.value = 1 - smooth(clamp01((p - DISSOLVE_END * 0.45) / (DISSOLVE_END * 0.5)));
  const z = START_Z - d * 1.5 + (END_Z - START_Z + 1.5) * walk;
  sc.camera.position.set(Math.sin(walk * Math.PI) * 0.6, EYE_Y + walk * 0.9, z);
  sc.look.set(0, 3.4 - walk * (3.4 - ART.y), HALL_FAR);
  sc.camera.lookAt(sc.look);
  return d;
}

/* ------------------------------------------------------------------ run */
function run(stage, ctx, THREE, renderer, dom) {
  dom.view.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const s = { speed: ctx.speed, raf: 0, last: 0, target: 0, cur: 0, visible: true, destroyed: false, t: 0, colors: ctx.colors, loaded: 0 };
  const sc = buildScene(THREE, ctx, () => { s.loaded++; if (!s.raf && !s.destroyed) render(); });
  applyColors(THREE, sc, ctx.colors, ctx.mix);
  const dpr = () => renderer.getPixelRatio();

  function render() {
    const d = poseView(sc, s.cur);
    renderer.clear(); renderer.render(sc.scene, sc.camera);
    if (d < 1) { renderer.clearDepth(); renderer.render(sc.overlay.scene, sc.overlay.camera); }
    ctx.frames.count++;
    dom.bar.style.setProperty('--p', s.cur.toFixed(4));
    dom.hint.style.opacity = s.cur > 0.92 ? '0' : '1';
  }
  const resize = () => {
    const w = Math.max(1, stage.clientWidth); const h = Math.max(1, stage.clientHeight);
    renderer.setSize(w, h, false);
    sc.camera.aspect = w / h; sc.camera.fov = w / h < 1 ? 72 : 55; sc.camera.updateProjectionMatrix();
    redrawPage(sc, Math.round(w * dpr()), Math.round(h * dpr()), s.colors, ctx.mix, dpr());
    if (!s.raf) render();
  };

  const step = (now) => {
    const dt = Math.min(MAX_DT, (now - (s.last || now)) / 1000); s.last = now;
    if (ctx.mini) { s.t += dt * s.speed; s.target = 0.5 - 0.5 * Math.cos(s.t * MINI_RATE * Math.PI * 2); }
    s.cur += (s.target - s.cur) * (1 - Math.exp(-dt * SMOOTH * s.speed));
    if (!ctx.mini && Math.abs(s.target - s.cur) < DONE_EPS) s.cur = s.target;
    render();
    if (!ctx.mini && s.cur === s.target) { s.raf = 0; return; }
    s.raf = requestAnimationFrame(step);
  };
  const canRun = () => !ctx.reduced && s.visible && !document.hidden && !s.destroyed;
  const kick = () => { if (s.raf || !canRun()) return; s.last = 0; s.raf = requestAnimationFrame(step); };
  const stop = () => { cancelAnimationFrame(s.raf); s.raf = 0; };
  const sync = () => (canRun() ? kick() : stop());

  const onScroll = () => {
    const el = dom.scroller; const max = el.scrollHeight - el.clientHeight;
    s.target = max > 0 ? clamp01(el.scrollTop / max) : 0;
    if (ctx.reduced) { s.cur = s.target; render(); } else kick();
  };
  dom.scroller.addEventListener('scroll', onScroll, { passive: true });
  const ro = new ResizeObserver(resize); ro.observe(stage);
  const io = new IntersectionObserver((en) => { s.visible = en[0].isIntersecting; sync(); });
  io.observe(stage);
  document.addEventListener('visibilitychange', sync);
  resize(); sync();

  return {
    replay() { dom.scroller.scrollTop = 0; s.target = 0; s.t = 0; if (ctx.reduced) { s.cur = 0; render(); } else kick(); },
    setSpeed(v) { s.speed = v; },
    setColors(c) { s.colors = c; applyColors(THREE, sc, c, ctx.mix); resize(); },
    state: () => ({ webgl: true, running: s.raf !== 0, progress: +s.cur.toFixed(4), target: +s.target.toFixed(4),
      dissolve: +sc.overlay.uniforms.uP.value.toFixed(3), headline: +sc.overlay.uniforms.uHeadA.value.toFixed(3),
      cameraZ: +sc.camera.position.z.toFixed(2), wallZ: HALL_FAR, loaded: s.loaded }),
    destroy() {
      s.destroyed = true; stop(); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      dom.scroller.removeEventListener('scroll', onScroll);
      disposeAll(sc);
      renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss();
      cleanupDom(stage, dom);
    },
  };
}

function disposeAll(sc) {
  sc.hall.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  Object.values(sc.mats).forEach((m) => m.dispose());
  Object.values(sc.tex).forEach((t) => t.dispose());
  sc.art.textures.forEach((t) => t.dispose());
  const o = sc.overlay; o.pageTex.dispose(); o.headTex.dispose(); o.mat.dispose(); o.geo.dispose();
  o.page.width = o.page.height = o.head.width = o.head.height = 0;
  sc.sun.dispose(); sc.spot.dispose(); sc.hemi.dispose();
}
