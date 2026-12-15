/* fx/effects/draggable-3d-gallery.js: a curved wall of images on the inside of a cylinder, seen from near its centre
 * (reel 2, #7, unseen.co). Drag to turn the wall, throw it and it keeps spinning with inertia and friction. While it
 * moves, every plane tilts and swings in depth by its own amount, so the wall feels loose, then settles flat.
 * A faint grid lies on the floor and a fainter globe grid sits behind the wall. Arrow keys nudge it; mini mode spins slowly.
 * Render on demand: the rAF loop stops as soon as the wall and every plane have settled. */

const MAX_DPR = 2;
const RADIUS = 8.6;                 /* the cylinder the planes sit on */
const CAM_BACK = 3;               /* camera sits this far behind the centre, so the edges of the wall swing closer */
const COLS = 14;                  /* planes per row around the full circle */
const ROWS = [-3.1, 0, 3.1];    /* row heights */
const PHOTO_H = [2.3, 2.9];       /* min and max height of a portrait card */
const PAGE_H = [1.7, 2.0];        /* min and max height of a page screenshot */
const FLOOR_Y = -5.2;
const GRID_CELL = 1.6;
const GRID_CELLS = 36;
const GLOBE_R = 22;
const DRAG_GAIN = 2.2;            /* radians per stage width dragged */
const LIFT_GAIN = 3.2;            /* world units per stage height dragged */
const LIFT_LIMIT = 1.4;
const FRICTION = 1.9;             /* per second, exponential */
const LIFT_FRICTION = 5;
const MAX_SPIN = 6;               /* rad/s */
const NUDGE = 1.25;               /* rad/s added by an arrow key */
const NUDGE_STILL = 0.45;         /* radians jumped by an arrow key with motion off */
const TILT_K = 0.07;              /* roll per rad/s */
const DEPTH_K = 0.55;             /* depth swing per rad/s */
const SPRING = 7;                 /* per second: how fast each plane follows its tilt and depth target */
const MINI_SPIN = 0.16;           /* rad/s */
const INTRO_MS = 1500;
const INTRO_TURN = -0.9;          /* the wall swings in from this angle */
const SETTLE = 0.01;              /* rad/s (and a tenth of that for tilt) below which the wall counts as still */
const MAX_DT = 0.1;
const HOLD_MS = 140;              /* a pointer held this long before release drops the throw */

const IMAGES = [
  ...['landing', 'portfolio', 'dashboard', 'case-study', 'deck', 'story', 'components', 'imagery', 'card', 'posts', 'newsletter', 'photos', 'slides', 'voice', 'letterhead', '404'].map((n) => `templates/previews/${n}.webp`),
  ...['01-burgundy-shirt', '02-sand-suit', '03-bw-sunglasses', '04-city-coat', '05-black-blazer', '06-grey-blazer-tie', '07-white-shirt', '08-camel-coat', '09-camel-suit', '10-olive-suit', '11-ivory-turtleneck', '12-charcoal-blazer', '13-ivory-suit', '14-silk-blouse', '15-cream-suit-seated', '16-men-knit-polo', '17-men-brown-suit', '18-men-cream-suit', '19-men-bw-blazer', '20-men-brown-double-breasted', '21-men-beige-suit', '22-men-brown-jacket', '23-men-linen-shirt', '24-men-lineup', '25-men-black-coat', '26-black-suit-outfit'].map((n) => `photos/${n}.webp`),
];

const css = `
.fxdg-root { position: absolute; inset: 0; touch-action: none; cursor: grab; outline: none; }
.fxdg-root.is-drag { cursor: grabbing; }
.fxdg-root canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxdg-ui { position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; gap: 8px; padding: 6cqmin 3cqw 2.4cqmin; background: linear-gradient(to top, color-mix(in srgb, var(--fx-bg) 88%, transparent), transparent); pointer-events: none; font: 500 clamp(10px, 1.1cqw, 13px)/1.3 'Geist Mono', ui-monospace, monospace; color: var(--fx-muted); }
.fxdg-ui button { pointer-events: auto; width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; background: var(--fx-bg); box-shadow: inset 0 0 0 1px var(--fx-line); color: var(--fx-ink); cursor: pointer; transition: background .15s; }
.fxdg-ui button:hover { background: color-mix(in srgb, var(--fx-ink) 12%, var(--fx-bg)); }
.fxdg-ui button svg { width: 18px; height: 18px; }
.fxdg-hint { margin-left: 6px; }
.fxdg-count { margin-left: auto; color: var(--fx-ink); font-variant-numeric: tabular-nums; }
.fxdg-fallback { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(5, 1fr); gap: 2cqw; align-content: center; padding: 6cqw; transform: perspective(60cqw) rotateY(0deg); }
.fxdg-fallback img { width: 100%; aspect-ratio: 4 / 5; object-fit: cover; border-radius: 4px; }
.fxdg-fallback img:nth-child(odd) { transform: translateY(4cqh); }
.fxdg-note { position: absolute; left: 3cqw; top: 3cqmin; margin: 0; font: 500 clamp(10px, 1.2cqw, 13px)/1.3 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); }
@container (max-width: 420px) { .fxdg-hint { display: none; } }
.fx-mini .fxdg-ui { display: none; }
`;

const ARROW = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

/* a tiny seeded random, so the wall is the same on every load */
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut4 = (t) => 1 - (1 - t) ** 4;

function buildDom(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxdg-root';
  root.tabIndex = 0;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-roledescription', '3D gallery');
  root.setAttribute('aria-label', 'A curved wall of images. Drag or throw it, or use the left and right arrow keys to turn it.');
  root.innerHTML = `<div class="fxdg-ui">
      <button type="button" data-dir="-1" aria-label="Turn the wall left">${ARROW('M15 6l-6 6 6 6')}</button>
      <button type="button" data-dir="1" aria-label="Turn the wall right">${ARROW('M9 6l6 6-6 6')}</button>
      <span class="fxdg-hint">Drag and throw. Arrow keys nudge.</span>
      <span class="fxdg-count" aria-live="polite">01 / ${String(IMAGES.length).padStart(2, '0')}</span>
    </div>`;
  if (ctx.mini) stage.classList.add('fx-mini');
  stage.append(style, root);
  return { style, root, count: root.querySelector('.fxdg-count'), ui: root.querySelector('.fxdg-ui') };
}

function showFallback(dom, ctx) {
  const f = document.createElement('div'); f.className = 'fxdg-fallback'; f.setAttribute('aria-hidden', 'true');
  f.innerHTML = IMAGES.filter((s) => s.startsWith('photos')).slice(0, 10).map((s) => `<img src="${ctx.base}${s}" alt="">`).join('');
  const n = document.createElement('p'); n.className = 'fxdg-note'; n.textContent = 'WebGL is not available here, so the wall is shown flat and still.';
  dom.root.prepend(f); dom.root.append(n); dom.ui.remove();
}

function makeRenderer(THREE, ctx) {
  if (ctx.options.forceFallback) throw new Error('forced');
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  if (!r.getContext()) throw new Error('no context');
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, ctx.mini ? 1 : MAX_DPR));
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

export async function mount(stage, ctx) {
  const dom = buildDom(stage, ctx);
  let THREE; let renderer;
  try { THREE = await ctx.need('three'); renderer = makeRenderer(THREE, ctx); }
  catch {
    showFallback(dom, ctx);
    return { replay() {}, setSpeed() {}, setColors() {}, state: () => ({ webgl: false, running: false }),
      destroy() { dom.style.remove(); dom.root.remove(); stage.classList.remove('fx-mini'); } };
  }
  return run(stage, ctx, THREE, renderer, dom);
}

/* ------------------------------------------------------------------ scene */
function buildPlanes(THREE, wall, ctx) {
  const rand = rng(7);
  const geo = new THREE.PlaneGeometry(1, 1);
  const loader = new THREE.TextureLoader();
  const planes = [];
  const step = (Math.PI * 2) / COLS;
  ROWS.forEach((y, r) => {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const a = c * step + (r % 2 ? step / 2 : 0) + (rand() - 0.5) * step * 0.2;
      const holder = new THREE.Object3D();
      holder.position.set(Math.sin(a) * RADIUS, y + (rand() - 0.5) * 0.5, -Math.cos(a) * RADIUS);
      holder.lookAt(0, holder.position.y, 0);
      const src = IMAGES[i % IMAGES.length];
      const photo = src.startsWith('photos');
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
      const cardMat = photo ? new THREE.MeshBasicMaterial({ transparent: true, opacity: 1 }) : null;
      const pivot = new THREE.Group();
      const img = new THREE.Mesh(geo, mat);
      if (photo) { const card = new THREE.Mesh(geo, cardMat); card.position.z = -0.01; pivot.add(card); }
      pivot.add(img);
      const h = photo ? PHOTO_H[0] + rand() * (PHOTO_H[1] - PHOTO_H[0]) : PAGE_H[0] + rand() * (PAGE_H[1] - PAGE_H[0]);
      pivot.scale.set(h * (photo ? 0.8 : 1.6), h, 1);
      holder.add(pivot); wall.add(holder);
      planes.push({ mesh: pivot, mat, cardMat, tone: i % 3, h, col: c, angle: a, tiltF: (rand() * 0.8 + 0.6) * (rand() < 0.5 ? -1 : 1), depthF: rand() * 0.9 + 0.4, tilt: 0, depth: 0, tex: null, src });
    }
  });
  return { geo, planes, loader };
}

function loadTextures(THREE, built, ctx, onLoad) {
  built.planes.forEach((p) => {
    built.loader.load(ctx.base + p.src, (tex) => {
      if (p.dead) { tex.dispose(); return; }
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      p.tex = tex; p.mat.map = tex; p.mat.color.set(0xffffff); p.mat.needsUpdate = true;
      const asp = tex.image.width / tex.image.height;
      p.mesh.scale.set(p.h * asp, p.h, 1);
      onLoad();
    }, undefined, () => onLoad());
  });
}

function buildGrids(THREE) {
  const pts = [];
  const half = (GRID_CELLS * GRID_CELL) / 2;
  for (let i = 0; i <= GRID_CELLS; i++) {
    const v = -half + i * GRID_CELL;
    pts.push(-half, FLOOR_Y, v, half, FLOOR_Y, v, v, FLOOR_Y, -half, v, FLOOR_Y, half);
  }
  const floorGeo = new THREE.BufferGeometry(); floorGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const globe = [];
  const seg = 64;
  for (let lat = -60; lat <= 60; lat += 15) {           /* rings */
    const y = Math.sin(lat * Math.PI / 180) * GLOBE_R; const rr = Math.cos(lat * Math.PI / 180) * GLOBE_R;
    for (let k = 0; k < seg; k++) { const a0 = (k / seg) * Math.PI * 2; const a1 = ((k + 1) / seg) * Math.PI * 2; globe.push(Math.sin(a0) * rr, y, Math.cos(a0) * rr, Math.sin(a1) * rr, y, Math.cos(a1) * rr); }
  }
  for (let lon = 0; lon < 360; lon += 15) {             /* meridians */
    const a = lon * Math.PI / 180;
    for (let k = 0; k < seg / 2; k++) {
      const b0 = -Math.PI / 2 + (k / (seg / 2)) * Math.PI; const b1 = -Math.PI / 2 + ((k + 1) / (seg / 2)) * Math.PI;
      globe.push(Math.sin(a) * Math.cos(b0) * GLOBE_R, Math.sin(b0) * GLOBE_R, Math.cos(a) * Math.cos(b0) * GLOBE_R, Math.sin(a) * Math.cos(b1) * GLOBE_R, Math.sin(b1) * GLOBE_R, Math.cos(a) * Math.cos(b1) * GLOBE_R);
    }
  }
  const globeGeo = new THREE.BufferGeometry(); globeGeo.setAttribute('position', new THREE.Float32BufferAttribute(globe, 3));
  const floorMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 1 });
  const globeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 1 });
  return { floor: new THREE.LineSegments(floorGeo, floorMat), globe: new THREE.LineSegments(globeGeo, globeMat), floorMat, globeMat };
}

function applyColors(THREE, sc, c, mix) {
  sc.scene.background = new THREE.Color(c.bg);
  sc.scene.fog.color.set(c.bg);
  sc.grids.floorMat.color.set(mix(c.bg, c.ink, c.dark ? 0.26 : 0.3));
  sc.grids.globeMat.color.set(mix(c.bg, c.ink, c.dark ? 0.09 : 0.08));
  sc.placeholder = mix(c.bg, c.ink, 0.1);
  const tones = [c.soft, mix(c.bg, c.ink, c.dark ? 0.16 : 0.1), mix(c.bg, c.accent, c.dark ? 0.2 : 0.14)];
  sc.planes.forEach((p) => {
    p.mat.color.set(p.tex ? 0xffffff : sc.placeholder);
    if (p.cardMat) p.cardMat.color.set(tones[p.tone]);
  });
}

function buildScene(THREE, ctx) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 14, 34);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 80);
  camera.position.set(0, 0, CAM_BACK);
  camera.lookAt(0, 0, -RADIUS);
  const world = new THREE.Group(); const wall = new THREE.Group();
  scene.add(world); world.add(wall);
  const built = buildPlanes(THREE, wall, ctx);
  const grids = buildGrids(THREE);
  world.add(grids.floor, grids.globe);
  const sc = { scene, camera, world, wall, grids, planes: built.planes, geo: built.geo, loader: built.loader, placeholder: '#000' };
  applyColors(THREE, sc, ctx.colors, ctx.mix);
  return sc;
}

/* ------------------------------------------------------------------ motion */
function updateCount(sc, s, dom) {
  const a = ((s.rot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let best = 0; let bd = 9;
  sc.planes.forEach((p, i) => {
    if (Math.abs(p.mesh.parent.position.y) > 1) return;           /* the middle row only */
    const d = Math.abs(Math.atan2(Math.sin(p.angle - a), Math.cos(p.angle - a)));
    if (d < bd) { bd = d; best = i; }
  });
  dom.count.textContent = `${String((best % IMAGES.length) + 1).padStart(2, '0')} / ${String(IMAGES.length).padStart(2, '0')}`;
}

/* place everything for the current state; dt = 0 snaps the springs */
function pose(sc, s, ctx, dt) {
  const it = easeOut4(s.intro);
  sc.wall.rotation.y = s.rot + INTRO_TURN * (1 - it);
  sc.grids.floor.rotation.y = sc.wall.rotation.y;
  sc.grids.globe.rotation.y = sc.wall.rotation.y * 0.35;
  sc.wall.position.y = s.lift;
  const k = dt ? 1 - Math.exp(-dt * SPRING) : 1;
  const v = ctx.reduced ? 0 : s.vel + (1 - it) * 2.2;
  sc.planes.forEach((p) => {
    const local = easeOut4(clamp((s.intro - (p.col / COLS) * 0.35) / 0.65, 0, 1));
    p.mat.opacity = local; if (p.cardMat) p.cardMat.opacity = local;
    p.tilt += (v * TILT_K * p.tiltF - p.tilt) * k;
    p.depth += (-Math.abs(v) * DEPTH_K * p.depthF - p.depth) * k;
    p.mesh.rotation.z = p.tilt;
    p.mesh.rotation.y = p.tilt * 0.8;
    p.mesh.position.z = p.depth + (1 - local) * -2.5;
  });
}

/* inertia, friction and the springy lift limit */
function advance(s, ctx, dt) {
  if (s.intro < 1) s.intro = Math.min(1, s.intro + (dt * 1000) / INTRO_MS);
  if (ctx.mini) s.rot += MINI_SPIN * dt;
  if (s.drag) return;
  s.rot += s.vel * dt; s.vel *= Math.exp(-FRICTION * dt);
  s.lift += s.liftVel * dt; s.liftVel *= Math.exp(-LIFT_FRICTION * dt);
  const over = s.lift - clamp(s.lift, -LIFT_LIMIT, LIFT_LIMIT);
  if (over) { s.lift -= over * (1 - Math.exp(-dt * 8)); s.liftVel *= 0.8; }
}

const settled = (sc, s) => !s.drag && s.intro >= 1 && Math.abs(s.vel) < SETTLE && Math.abs(s.liftVel) < SETTLE
  && Math.abs(s.lift) <= LIFT_LIMIT && sc.planes.every((p) => Math.abs(p.tilt) < SETTLE / 10 && Math.abs(p.depth) < SETTLE);

/* a rAF loop that only runs while allowed: motion on, stage on screen, document visible. tick(dt) returns true to go on */
function makeLoop(ctx, stage, tick) {
  const L = { raf: 0, last: 0, visible: true, dead: false };
  const frame = (now) => { const dt = Math.min(MAX_DT, (now - (L.last || now)) / 1000); L.last = now; L.raf = 0; if (tick(dt)) L.raf = requestAnimationFrame(frame); };
  const can = () => !ctx.reduced && L.visible && !document.hidden && !L.dead;
  L.kick = () => { if (!L.raf && can()) { L.last = 0; L.raf = requestAnimationFrame(frame); } };
  L.stop = () => { cancelAnimationFrame(L.raf); L.raf = 0; };
  const sync = () => (can() ? L.kick() : L.stop());
  const io = new IntersectionObserver((en) => { L.visible = en[0].isIntersecting; sync(); });
  io.observe(stage);
  document.addEventListener('visibilitychange', sync);
  L.dispose = () => { L.dead = true; L.stop(); io.disconnect(); document.removeEventListener('visibilitychange', sync); };
  return L;
}

function disposeScene(sc, renderer) {
  sc.planes.forEach((p) => { p.dead = true; if (p.tex) p.tex.dispose(); p.mat.dispose(); if (p.cardMat) p.cardMat.dispose(); });
  sc.geo.dispose(); sc.grids.floor.geometry.dispose(); sc.grids.globe.geometry.dispose(); sc.grids.floorMat.dispose(); sc.grids.globeMat.dispose();
  renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss();
}

/* ------------------------------------------------------------------ run */
function run(stage, ctx, THREE, renderer, dom) {
  dom.root.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const sc = buildScene(THREE, ctx);
  const s = { speed: ctx.speed, rot: 0, vel: 0, lift: 0, liftVel: 0, drag: null, intro: ctx.reduced || ctx.mini ? 1 : 0, loaded: 0, gap: 0 };
  const still = () => { pose(sc, s, ctx, 0); renderer.render(sc.scene, sc.camera); ctx.frames.count++; updateCount(sc, s, dom); };
  const loop = makeLoop(ctx, stage, (raw) => {
    const dt = raw * s.speed;
    advance(s, ctx, dt); pose(sc, s, ctx, dt);
    renderer.render(sc.scene, sc.camera); ctx.frames.count++; updateCount(sc, s, dom);
    if (ctx.mini || !settled(sc, s)) return true;
    s.vel = 0; s.liftVel = 0; return false;
  });
  const resize = () => {
    const w = Math.max(1, stage.clientWidth); const h = Math.max(1, stage.clientHeight);
    renderer.setSize(w, h, false);
    sc.camera.aspect = w / h; sc.camera.fov = w / h < 1 ? 62 : 52;   /* portrait: open the lens so more than one column shows */
    sc.camera.updateProjectionMatrix();
    if (!loop.raf) still();
  };
  loadTextures(THREE, sc, ctx, () => { s.loaded++; if (!loop.raf) still(); });
  const input = wireInput(stage, ctx, dom, s, { kick: loop.kick, still });
  const ro = new ResizeObserver(resize); ro.observe(stage);
  resize(); loop.kick();
  return {
    replay() { Object.assign(s, { rot: 0, vel: 0, lift: 0, liftVel: 0, intro: ctx.reduced || ctx.mini ? 1 : 0 }); if (ctx.reduced) still(); else loop.kick(); },
    setSpeed(v) { s.speed = v; },
    setColors(c) { applyColors(THREE, sc, c, ctx.mix); if (!loop.raf) still(); },
    state: () => ({ webgl: true, running: loop.raf !== 0, rotation: +s.rot.toFixed(4), velocity: +s.vel.toFixed(4), lift: +s.lift.toFixed(3),
      dragging: !!s.drag, releaseGap: s.gap, intro: +s.intro.toFixed(3), loaded: s.loaded, planes: sc.planes.length,
      maxTilt: +Math.max(...sc.planes.map((p) => Math.abs(p.tilt))).toFixed(4) }),
    destroy() {
      loop.dispose(); ro.disconnect(); input.off(); disposeScene(sc, renderer);
      dom.style.remove(); dom.root.remove(); stage.classList.remove('fx-mini');
    },
  };
}

/* ------------------------------------------------------------------ input: drag, throw, keys, buttons */
function wireInput(stage, ctx, dom, s, { kick, still }) {
  const root = dom.root;
  const nudge = (dir) => {
    if (ctx.reduced) { s.rot += dir * NUDGE_STILL; still(); return; }
    s.vel = clamp(s.vel + dir * NUDGE, -MAX_SPIN, MAX_SPIN); kick();
  };
  const down = (e) => {
    if (e.button > 0 || e.target.closest('button')) return;
    root.setPointerCapture(e.pointerId);
    s.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    s.vel = 0; s.liftVel = 0; root.classList.add('is-drag'); kick();
  };
  const move = (e) => {
    const d = s.drag; if (!d || d.id !== e.pointerId) return;
    const now = performance.now(); const dt = Math.max(0.008, (now - d.t) / 1000);
    const da = ((e.clientX - d.x) / stage.clientWidth) * DRAG_GAIN;
    const dl = -((e.clientY - d.y) / stage.clientHeight) * LIFT_GAIN;
    s.rot -= da;                                    /* drag right and the images follow to the right */
    s.lift = clamp(s.lift + dl, -LIFT_LIMIT * 1.3, LIFT_LIMIT * 1.3);
    s.vel = clamp(s.vel * 0.5 - (da / dt) * 0.5, -MAX_SPIN, MAX_SPIN);   /* smoothed throw speed */
    s.liftVel = s.liftVel * 0.5 + (dl / dt) * 0.5;
    d.x = e.clientX; d.y = e.clientY; d.t = now;
    if (ctx.reduced) still();
  };
  const up = (e) => {
    const d = s.drag; if (!d || d.id !== e.pointerId) return;
    s.gap = Math.round(performance.now() - d.t);
    if (s.gap > HOLD_MS) { s.vel = 0; s.liftVel = 0; }   /* held still before letting go: no throw */
    s.drag = null; root.classList.remove('is-drag');
    if (ctx.reduced) { s.vel = 0; s.liftVel = 0; s.lift = clamp(s.lift, -LIFT_LIMIT, LIFT_LIMIT); still(); } else kick();
  };
  const key = (e) => {
    if (e.target !== root) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); nudge(e.key === 'ArrowLeft' ? -1 : 1); }
  };
  const click = (e) => { const b = e.target.closest('button[data-dir]'); if (b) nudge(Number(b.dataset.dir)); };
  root.addEventListener('pointerdown', down);
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', up);
  root.addEventListener('keydown', key);
  root.addEventListener('click', click);
  return { off() { ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'keydown', 'click'].forEach((t, i) => root.removeEventListener(t, [down, move, up, up, key, click][i])); } };
}
