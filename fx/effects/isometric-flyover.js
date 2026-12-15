/* fx/effects/isometric-flyover.js: an orthographic, isometric camera glides over a landscape of 3D blocks on a grid
 * (reel 2, #5, Crosswire "Identity OS"). Scrolling the inner scroller moves the camera along a path; between sections
 * the blocks rise, sink and reshape (square tiles and quarter-round tiles with their curved remainders), in a wave.
 * Section labels lie on the ground as canvas-texture text. Soft directional light with shadows; all colours from the palette.
 * Render on demand: the loop runs only while the eased progress is catching up with the scroll. */

const MAX_DPR = 2;
const CELL = 2;                  /* world size of one grid cell */
const GAP = 0.05;                /* seam between cells */
const HALF = 11;                 /* cells from the centre to each edge (a 22 x 22 grid) */
const BASE = 3;                  /* every block reaches down to y = -BASE, so sunk cells show their walls */
const SPLIT_SHARE = 0.16;        /* share of cells cut into a quarter round and its remainder */
const FLAT_R = 2.7;              /* cells kept flat around each section's label */
const FRONT_SHIFT = 5;           /* and a second flat zone this far toward the camera */
const RAISE_SHARE = 0.24;
const SINK_SHARE = 0.08;
const STEP_H = 0.25;             /* heights snap to this, for a built, blocky feel */
const MAX_DELAY = 0.45;          /* how far behind the slowest cell lags in a section change */
const SMOOTH = 4.2;              /* per second: how fast the view catches up with the scroll */
const DONE_EPS = 0.0004;
const VIEW_H = 10;               /* world units shown vertically on a landscape stage */
const VIEW_W_PORTRAIT = 10;      /* world units shown across on a portrait stage */
const AZIMUTH = 38 * Math.PI / 180;
const ELEVATION = 32 * Math.PI / 180;
const CAM_DIST = 40;
const SHADOW_SIZE = 16;
const MINI_RATE = 0.12;          /* mini mode: path cycles per second at 1x */
const MAX_DT = 0.1;

const SECTIONS = [
  { label: 'ONBOARDING', eyebrow: 'Automated onboarding', text: 'New people get the right access on day one. (sample)', at: [-8, 0, 6] },
  { label: 'ACCESS', eyebrow: 'Live access reviews', text: 'Every key, checked and trimmed as roles change. (sample)', at: [0, 0, 0] },
  { label: 'OFFBOARDING', eyebrow: 'Clean offboarding', text: 'When someone leaves, every door closes at once. (sample)', at: [8, 0, -6] },
];

const css = `
.fxif-view { position: absolute; inset: 0; }
.fxif-view canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxif-root .fx-scroller { z-index: 2; }
.fxif-root .fx-scroller:focus-visible { outline-offset: -4px; }
.fxif-track { height: 420%; }
.fxif-cap { position: absolute; left: 4cqw; bottom: 5cqmin; z-index: 3; max-width: min(34ch, 80cqw); pointer-events: none; color: var(--fx-ink); }
.fxif-cap div { position: absolute; left: 0; bottom: 0; width: max-content; max-width: min(34ch, 80cqw); opacity: 0; transform: translateY(10px);
  transition: opacity calc(260ms / var(--fx-speed, 1)) ease-out, transform calc(420ms / var(--fx-speed, 1)) cubic-bezier(.22, 1, .36, 1); }
.fxif-cap div.is-on { opacity: 1; transform: none; transition-delay: calc(120ms / var(--fx-speed, 1)); }
.fxif-cap small { display: block; margin-bottom: 6px; font: 500 clamp(9px, 1cqw, 12px)/1.2 'Geist Mono', ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; }
.fxif-cap p { margin: 0; font: 500 clamp(14px, 2.1cqw, 26px)/1.18 'Plus Jakarta Sans', system-ui, sans-serif; letter-spacing: -.02em; text-wrap: balance; }
.fxif-cap div::before { content: ''; position: absolute; inset: -14px -18px; z-index: -1; border-radius: 14px; background: color-mix(in srgb, var(--fx-bg) 72%, transparent); backdrop-filter: blur(6px); }
.fxif-bar { position: absolute; right: 2.4cqw; top: 50%; z-index: 3; width: 2px; height: 30cqh; transform: translateY(-50%); background: color-mix(in srgb, var(--fx-ink) 22%, transparent); border-radius: 2px; pointer-events: none; }
.fxif-bar i { position: absolute; left: 0; top: 0; width: 100%; height: 100%; background: var(--fx-ink); border-radius: 2px; transform-origin: top; transform: scaleY(var(--p, 0)); }
.fxif-hint { position: absolute; right: 2.4cqw; top: 3cqmin; z-index: 3; margin: 0; font: 500 clamp(9px, 1cqw, 12px)/1 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); pointer-events: none; padding: 8px 10px; border-radius: 999px; background: color-mix(in srgb, var(--fx-bg) 72%, transparent); }
.fxif-note { position: absolute; left: 4cqw; top: 4cqmin; z-index: 3; margin: 0; font: 500 clamp(10px, 1.2cqw, 13px)/1.3 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); }
.fxif-fallback { position: absolute; inset: 0; background:
  linear-gradient(150deg, transparent 0 46%, var(--fx-line) 46% 47%, transparent 47%) 0 0 / 22cqw 13cqw,
  linear-gradient(30deg, transparent 0 46%, var(--fx-line) 46% 47%, transparent 47%) 0 0 / 22cqw 13cqw,
  linear-gradient(115deg, var(--fx-soft), var(--fx-accent)); }
.fx-reduced .fxif-cap div { transition: none; }
.fx-mini .fxif-cap, .fx-mini .fxif-bar, .fx-mini .fxif-hint, .fx-mini .fx-scroller { display: none; }
`;

/* a tiny seeded random, so the landscape is the same on every load */
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);

function buildDom(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxif-root';
  root.style.cssText = 'position:absolute;inset:0';
  root.innerHTML = `
    <div class="fxif-view"></div>
    <div class="fx-scroller" tabindex="0" aria-label="Isometric flyover. Scroll to fly over the blocks through three sections."><div class="fxif-track"></div></div>
    <div class="fxif-cap" aria-live="polite">${SECTIONS.map((s, i) => `<div class="${i ? '' : 'is-on'}"><small>${s.eyebrow}</small><p>${s.text}</p></div>`).join('')}</div>
    <div class="fxif-bar" aria-hidden="true"><i></i></div>
    <p class="fxif-hint" aria-hidden="true">Scroll to fly</p>`;
  if (ctx.mini) stage.classList.add('fx-mini');
  if (ctx.reduced) stage.classList.add('fx-reduced');
  stage.append(style, root);
  return { style, root, view: root.querySelector('.fxif-view'), scroller: root.querySelector('.fx-scroller'),
    caps: [...root.querySelectorAll('.fxif-cap div')], bar: root.querySelector('.fxif-bar') };
}

function cleanupDom(stage, dom) {
  dom.style.remove(); dom.root.remove(); stage.classList.remove('fx-mini', 'fx-reduced');
}

function showFallback(dom) {
  dom.view.innerHTML = '<div class="fxif-fallback"></div><p class="fxif-note">WebGL is not available here, so this is a flat still of the block landscape.</p>';
  [dom.scroller, dom.bar, dom.root.querySelector('.fxif-hint')].forEach((el) => el.remove());
}

function makeRenderer(THREE, ctx) {
  if (ctx.options.forceFallback) throw new Error('forced');
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  if (!r.getContext()) throw new Error('no context');
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, ctx.mini ? 1 : MAX_DPR));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.enabled = !ctx.mini;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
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

/* ------------------------------------------------------------------ the landscape: cells and their heights per section */
function sectionHeight(rand, cx, cz, k) {
  const at = SECTIONS[k].at;
  const near = (ox, oz, r) => Math.hypot(cx * CELL - at[0] - ox, cz * CELL - at[2] - oz) / CELL < r;
  /* keep the label's ground flat, and the cells between it and the camera low, so nothing hides the text */
  if (near(0, 0, FLAT_R) || near(FRONT_SHIFT * Math.sin(AZIMUTH), FRONT_SHIFT * Math.cos(AZIMUTH), FLAT_R * 0.9)) return 0;
  const r = rand();
  if (r < RAISE_SHARE) return Math.round((0.25 + rand() * 1.9) / STEP_H) * STEP_H;
  if (r < RAISE_SHARE + SINK_SHARE) return -Math.round((0.4 + rand() * 0.8) / STEP_H) * STEP_H;
  return 0;
}

function makeCells() {
  const rand = rng(11);
  const cells = [];
  for (let i = -HALF; i < HALF; i++) {
    for (let j = -HALF; j < HALF; j++) {
      const cx = i + 0.5; const cz = j + 0.5;
      const split = rand() < SPLIT_SHARE;
      const parts = split ? ['disc', 'rest'] : ['box'];
      const delay = clamp01((cx - cz + HALF * 2) / (HALF * 4)) * MAX_DELAY * 0.7 + rand() * MAX_DELAY * 0.3;
      parts.forEach((kind) => cells.push({ kind, x: cx * CELL, z: cz * CELL, turn: Math.floor(rand() * 4), delay,
        h: SECTIONS.map((_, k) => sectionHeight(rand, cx, cz, k)) }));
    }
  }
  return cells;
}

function quarterShapes(THREE) {
  const S = CELL - GAP; const r = S - GAP * 1.4;
  const disc = new THREE.Shape(); disc.moveTo(0, 0); disc.lineTo(r, 0); disc.absarc(0, 0, r, 0, Math.PI / 2, false); disc.lineTo(0, 0);
  const rest = new THREE.Shape(); rest.moveTo(S, 0); rest.lineTo(S, S); rest.lineTo(0, S); rest.absarc(0, 0, S, Math.PI / 2, 0, true);
  return { disc, rest, S };
}

function buildGeometries(THREE) {
  const box = new THREE.BoxGeometry(CELL - GAP, 1, CELL - GAP); box.translate(0, -0.5, 0);
  const { disc, rest, S } = quarterShapes(THREE);
  const ext = (shape) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 18 });
    g.rotateX(Math.PI / 2); g.translate(-S / 2, 0, -S / 2);
    return g;
  };
  return { box, disc: ext(disc), rest: ext(rest) };
}

function makeTopMaterial(THREE, uniforms) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTopA; uniform vec3 uTopB; uniform vec2 uRes;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n float gk = clamp(gl_FragCoord.x / uRes.x * 0.75 + gl_FragCoord.y / uRes.y * 0.25, 0.0, 1.0);\n diffuseColor.rgb = mix(uTopA, uTopB, smoothstep(0.0, 1.0, gk));');
  };
  return m;
}

function buildMeshes(THREE, cells, geos, mats) {
  const groups = { box: [], disc: [], rest: [] };
  cells.forEach((c) => groups[c.kind].push(c));
  const meshes = {};
  Object.entries(groups).forEach(([kind, list]) => {
    const material = kind === 'box' ? [mats.side, mats.side, mats.top, mats.side, mats.side, mats.side] : [mats.top, mats.side];
    const m = new THREE.InstancedMesh(geos[kind], material, list.length);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    meshes[kind] = { mesh: m, list };
  });
  return meshes;
}

/* ------------------------------------------------------------------ labels on the ground */
function labelTexture(THREE, text) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "500 118px 'Plus Jakarta Sans', system-ui, sans-serif";
  if ('letterSpacing' in g) g.letterSpacing = '10px';
  g.fillText(text, 512, 100, 1000);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function buildLabels(THREE, scene) {
  const geo = new THREE.PlaneGeometry(8.4, 8.4 * 192 / 1024);
  return SECTIONS.map((s) => {
    const tex = labelTexture(THREE, s.label);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
    const plane = new THREE.Mesh(geo, mat); plane.rotation.x = -Math.PI / 2;
    const holder = new THREE.Group(); holder.rotation.y = Math.PI / 2; holder.position.set(s.at[0], 0.012, s.at[2]);
    holder.add(plane); scene.add(holder);
    return { tex, mat, geo };
  });
}

/* ------------------------------------------------------------------ colours */
function palette(c, mix) {
  return {
    bg: c.bg,
    topA: mix(c.accent, c.bg, c.dark ? 0.42 : 0.3),
    topB: mix(c.accent, c.dark ? c.ink : c.bg, c.dark ? 0.38 : 0.45),
    side: mix(c.bg, c.ink, c.dark ? 0.22 : 0.6),
    label: c.dark ? c.ink : mix(c.ink, c.accent, 0.15),
  };
}

function applyColors(THREE, sc, c, mix) {
  const p = palette(c, mix);
  const lin = (hex) => new THREE.Color(hex);
  sc.scene.background = lin(p.bg);
  sc.uniforms.uTopA.value.copy(lin(p.topA)); sc.uniforms.uTopB.value.copy(lin(p.topB));
  sc.mats.side.color.set(p.side);
  sc.labels.forEach((l) => l.mat.color.set(p.label));
  sc.hemi.groundColor.set(p.side);
}

/* ------------------------------------------------------------------ scene */
function buildScene(THREE, ctx) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 120);
  const uniforms = { uTopA: { value: new THREE.Color() }, uTopB: { value: new THREE.Color() }, uRes: { value: new THREE.Vector2(1, 1) } };
  const mats = { top: makeTopMaterial(THREE, uniforms), side: new THREE.MeshLambertMaterial({ color: 0xffffff }) };
  const cells = makeCells();
  const geos = buildGeometries(THREE);
  const meshes = buildMeshes(THREE, cells, geos, mats);
  Object.values(meshes).forEach((m) => scene.add(m.mesh));
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.castShadow = !ctx.mini;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -SHADOW_SIZE, right: SHADOW_SIZE, top: SHADOW_SIZE, bottom: -SHADOW_SIZE, near: 1, far: 70 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 1.25);
  scene.add(sun, sun.target, hemi);
  const labels = buildLabels(THREE, scene);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(...SECTIONS[0].at), new THREE.Vector3(-4, 0, 4.5), new THREE.Vector3(...SECTIONS[1].at),
    new THREE.Vector3(4, 0, -1.5), new THREE.Vector3(...SECTIONS[2].at)]);
  const sc = { scene, camera, uniforms, mats, cells, geos, meshes, sun, hemi, labels, path, dummy: new THREE.Object3D(), focus: new THREE.Vector3() };
  applyColors(THREE, sc, ctx.colors, ctx.mix);
  return sc;
}

/* the path is split evenly between the stops; each stop sits at progress k / (n - 1) */
function stopProgress(k) { return k / (SECTIONS.length - 1); }

function cellHeight(c, p) {
  const u = p * (SECTIONS.length - 1);
  const k = Math.min(SECTIONS.length - 2, Math.floor(u));
  const local = smooth(clamp01((u - k - c.delay) / (1 - MAX_DELAY)));
  return c.h[k] + (c.h[k + 1] - c.h[k]) * local;
}

function updateInstances(sc, p) {
  const d = sc.dummy;
  Object.values(sc.meshes).forEach(({ mesh, list }) => {
    list.forEach((c, i) => {
      const h = cellHeight(c, p);
      d.position.set(c.x, h, c.z);
      d.rotation.set(0, c.turn * Math.PI / 2, 0);
      d.scale.set(1, h + BASE, 1);
      d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}

function updateView(sc, p) {
  sc.path.getPoint(clamp01(p), sc.focus);
  const dir = [Math.sin(AZIMUTH) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(AZIMUTH) * Math.cos(ELEVATION)];
  sc.camera.position.set(sc.focus.x + dir[0] * CAM_DIST, dir[1] * CAM_DIST, sc.focus.z + dir[2] * CAM_DIST);
  sc.camera.lookAt(sc.focus);
  sc.sun.position.set(sc.focus.x - 9, 22, sc.focus.z + 6);
  sc.sun.target.position.copy(sc.focus);
  sc.labels.forEach((l, k) => { l.mat.opacity = 1 - smooth(clamp01(Math.abs(p - stopProgress(k)) * (SECTIONS.length - 1) * 2.6)); });
}

function sizeCamera(sc, w, h) {
  const asp = w / h;
  const vh = asp >= 1 ? VIEW_H : VIEW_W_PORTRAIT / asp;
  Object.assign(sc.camera, { top: vh / 2, bottom: -vh / 2, left: (-vh * asp) / 2, right: (vh * asp) / 2 });
  sc.camera.updateProjectionMatrix();
}

/* ------------------------------------------------------------------ run */
function run(stage, ctx, THREE, renderer, dom) {
  dom.view.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const sc = buildScene(THREE, ctx);
  const s = { speed: ctx.speed, raf: 0, last: 0, target: 0, cur: 0, visible: true, destroyed: false, t: 0, section: 0 };

  const render = () => {
    updateInstances(sc, s.cur); updateView(sc, s.cur);
    renderer.render(sc.scene, sc.camera); ctx.frames.count++;
    dom.bar.style.setProperty('--p', s.cur.toFixed(4));
    const sec = Math.round(s.cur * (SECTIONS.length - 1));
    if (sec !== s.section) { s.section = sec; dom.caps.forEach((el, i) => el.classList.toggle('is-on', i === sec)); }
  };
  const resize = () => {
    const w = Math.max(1, stage.clientWidth); const h = Math.max(1, stage.clientHeight);
    renderer.setSize(w, h, false); sizeCamera(sc, w, h);
    renderer.getDrawingBufferSize(sc.uniforms.uRes.value);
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
    setColors(c) { applyColors(THREE, sc, c, ctx.mix); if (!s.raf) render(); },
    state: () => ({ webgl: true, running: s.raf !== 0, progress: +s.cur.toFixed(4), target: +s.target.toFixed(4), section: s.section,
      label: SECTIONS[s.section].label, focus: [+sc.focus.x.toFixed(2), +sc.focus.z.toFixed(2)],
      raised: sc.cells.filter((c) => cellHeight(c, s.cur) > 0.01).length, sunk: sc.cells.filter((c) => cellHeight(c, s.cur) < -0.01).length }),
    destroy() {
      s.destroyed = true; stop(); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      dom.scroller.removeEventListener('scroll', onScroll);
      Object.values(sc.meshes).forEach(({ mesh }) => mesh.dispose());
      Object.values(sc.geos).forEach((g) => g.dispose());
      sc.mats.top.dispose(); sc.mats.side.dispose();
      sc.labels.forEach((l) => { l.tex.dispose(); l.mat.dispose(); l.geo.dispose(); });
      sc.sun.dispose(); sc.hemi.dispose();
      renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss();
      cleanupDom(stage, dom);
    },
  };
}
