/* fx/effects/drivable-world.js: a small low-poly world seen from above at an angle, with a little car you drive with the
 * arrow keys or WASD (reel 2, #3, bruno-simon.com). The car accelerates, steers by speed and lets its tail slide a little;
 * Space pulls the handbrake for a proper drift. Cubes spell a word you can plough through; they tumble with simple custom
 * physics (velocity, gravity, friction, pushes, stacking) from ./drivable-world/physics.js. Trees and rocks block the way.
 * The camera follows the car. On touch a joystick pad appears. Render on demand: the loop stops once the car and every
 * cube are at rest. The stage takes focus (tabindex 0) and only swallows the driving keys while it has focus. */

import { CUBE, makeCubes, resetCubes, makeCar, stepCar, stepCubes, knockedCount } from './drivable-world/physics.js';

const MAX_DPR = 2;
const WORD = 'HELLO';
const WORD_Z = -5;
const START = { x: 0, z: 8, heading: Math.PI };
const ISLAND_R = 30;
const LIMIT_R = 27;
const CAM_OFFSET = [8.5, 16, 15];
const CAM_FOLLOW = 3.2;           /* per second */
const LEAD = 0.35;                /* the camera looks this many seconds ahead of the car */
const STEP = 1 / 120;             /* fixed physics step */
const MAX_DT = 0.1;
const REST_SPEED = 0.04;
const PAD_R = 56;                 /* joystick radius in px (the pad is 112px across) */
const MINI_RADIUS = 11;
const MINI_RATE = 0.35;           /* rad/s around the loop at 1x */
const STILL_STEPS = { drive: 26, settle: 360 };   /* reduced motion: one key press = this many steps, then settle */
const DROP = { h: 6, decay: 3.6, bounce: 2.3, end: 1.6 };   /* intro: the car falls in and bounces on its springs (s at 1x) */
const DOLLY = { from: 1.55, ms: 1700 };                       /* intro: the camera starts further out and eases in */
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'drift' };

const css = `
.fxdw-root { position: absolute; inset: 0; outline: none; touch-action: none; }
.fxdw-root canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fxdw-root:focus-visible::after { content: ''; position: absolute; inset: 0; box-shadow: inset 0 0 0 2px var(--fx-accent); pointer-events: none; }
.fxdw-hint { position: absolute; left: 3cqw; top: 3cqmin; margin: 0; max-width: calc(100% - 6cqw - 56px); padding: 8px 12px; border-radius: 12px; font: 500 clamp(10px, 1.1cqw, 13px)/1.35 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); background: color-mix(in srgb, var(--fx-bg) 82%, transparent); pointer-events: none; }
.fxdw-hint kbd { display: inline-block; min-width: 1.7em; padding: 1px 5px; margin: 0 1px; border-radius: 5px; box-shadow: inset 0 0 0 1px var(--fx-line); font: inherit; text-align: center; }
.fxdw-reset { position: absolute; right: 3cqw; top: 3cqmin; width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; background: var(--fx-bg); box-shadow: inset 0 0 0 1px var(--fx-line); color: var(--fx-ink); cursor: pointer; transition: background .15s; }
.fxdw-reset:hover { background: color-mix(in srgb, var(--fx-ink) 12%, var(--fx-bg)); }
.fxdw-reset svg { width: 18px; height: 18px; }
.fxdw-count { position: absolute; left: 3cqw; bottom: 3cqmin; margin: 0; padding: 6px 10px; border-radius: 999px; font: 500 clamp(10px, 1.1cqw, 13px)/1 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); background: color-mix(in srgb, var(--fx-bg) 82%, transparent); pointer-events: none; font-variant-numeric: tabular-nums; }
.fxdw-pad { position: absolute; right: 4cqw; bottom: 4cqmin; width: ${PAD_R * 2}px; height: ${PAD_R * 2}px; border-radius: 50%; display: none; background: color-mix(in srgb, var(--fx-bg) 55%, transparent); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--fx-ink) 40%, transparent); touch-action: none; }
.fxdw-pad i { position: absolute; left: 50%; top: 50%; width: 48px; height: 48px; margin: -24px 0 0 -24px; border-radius: 50%; background: var(--fx-ink); opacity: .9; transform: translate(var(--jx, 0px), var(--jy, 0px)); }
.fxdw-root.is-touch .fxdw-pad { display: block; }
.fxdw-note { position: absolute; left: 3cqw; bottom: 3cqmin; margin: 0; font: 500 clamp(10px, 1.2cqw, 13px)/1.3 'Geist Mono', ui-monospace, monospace; color: var(--fx-ink); }
.fxdw-fallback { position: absolute; inset: 0; background: radial-gradient(60% 55% at 50% 55%, color-mix(in srgb, var(--fx-accent) 70%, var(--fx-bg)) 0 70%, var(--fx-bg) 71%); }
.fxdw-fallback b { position: absolute; left: 50%; top: 48%; transform: translate(-50%, -50%) skewY(-8deg); font: 800 clamp(28px, 11cqw, 140px)/1 'Plus Jakarta Sans', system-ui, sans-serif; letter-spacing: .04em; color: color-mix(in srgb, var(--fx-ink) 80%, var(--fx-accent)); }
.fx-mini .fxdw-hint, .fx-mini .fxdw-reset, .fx-mini .fxdw-pad, .fx-mini .fxdw-count { display: none; }
`;

const RESET_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>';
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const coarse = () => matchMedia('(pointer: coarse)').matches;

function hintHtml(mode) {
  if (mode === 'touch') return 'Hold the pad and push to drive.';
  if (mode === 'focused') return 'Drive with <kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>. <kbd>Space</kbd> drifts.';
  return 'Click the world, then drive with the arrow keys or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>.';
}

function buildDom(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxdw-root';
  root.tabIndex = 0;
  root.setAttribute('role', 'application');
  root.setAttribute('aria-label', `A small world with a car. Use the arrow keys or W A S D to drive, and Space to drift. Knock over the blocks that spell ${WORD}.`);
  root.innerHTML = `<p class="fxdw-hint">${hintHtml(coarse() ? 'touch' : 'idle')}</p>
    <button class="fxdw-reset" type="button" aria-label="Reset the car and the blocks">${RESET_ICON}</button>
    <p class="fxdw-count" aria-live="polite">0 knocked over</p>
    <div class="fxdw-pad" aria-hidden="true"><i></i></div>`;
  if (coarse()) root.classList.add('is-touch');
  if (ctx.mini) stage.classList.add('fx-mini');
  stage.append(style, root);
  return { style, root, hint: root.querySelector('.fxdw-hint'), reset: root.querySelector('.fxdw-reset'), pad: root.querySelector('.fxdw-pad'), count: root.querySelector('.fxdw-count') };
}

function cleanupDom(stage, dom) { dom.style.remove(); dom.root.remove(); stage.classList.remove('fx-mini'); }

function showFallback(dom) {
  const f = document.createElement('div'); f.className = 'fxdw-fallback'; f.setAttribute('aria-hidden', 'true'); f.innerHTML = `<b>${WORD}</b>`;
  const n = document.createElement('p'); n.className = 'fxdw-note'; n.textContent = 'WebGL is not available here, so the world is a still picture and cannot be driven.';
  dom.root.prepend(f); dom.root.append(n); dom.hint.remove(); dom.reset.remove(); dom.pad.remove(); dom.count.remove();
}

function makeRenderer(THREE, ctx) {
  if (ctx.options.forceFallback) throw new Error('forced');
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  if (!r.getContext()) throw new Error('no context');
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, ctx.mini ? 1 : MAX_DPR));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.enabled = !ctx.mini;
  r.shadowMap.type = THREE.PCFShadowMap;            /* PCFSoftShadowMap is gone in three r187 */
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

/* ------------------------------------------------------------------ the world */
function worldPalette(c, mix) {
  const ground = mix(c.accent, c.bg, c.dark ? 0.22 : 0.12);
  return {
    sky: c.bg, ground, patch: mix(ground, c.bg, 0.3), car: c.ink, cabin: mix(c.ink, c.bg, 0.35), wheel: mix(c.bg, '#000000', 0.5),
    lamp: mix(c.accent, '#FFFFFF', 0.55), block: mix(c.ink, c.accent, 0.22), leaf: mix(c.accent, c.bg, c.dark ? 0.5 : 0.35),
    leaf2: mix(c.accent, c.bg, c.dark ? 0.68 : 0.55), trunk: mix(c.bg, c.ink, 0.25), rock: mix(c.bg, c.ink, c.dark ? 0.55 : 0.4),
  };
}

function makeMaterials(THREE) {
  const m = (flat = true) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: flat });
  return { ground: m(false), patch: m(false), car: m(), cabin: m(), wheel: m(), lamp: new THREE.MeshBasicMaterial(), block: m(), leaf: m(), leaf2: m(), trunk: m(), rock: m() };
}

function buildCar(THREE, mats, geos) {
  const car = new THREE.Group(); const body = new THREE.Group(); car.add(body);
  const box = (w, h, d, mat, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); geos.push(g); const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; body.add(m); return m; };
  box(1.5, 0.5, 2.5, mats.car, 0, 0.62, 0);
  box(1.25, 0.46, 1.15, mats.cabin, 0, 1.08, -0.2);
  box(0.32, 0.14, 0.06, mats.lamp, -0.45, 0.68, 1.26); box(0.32, 0.14, 0.06, mats.lamp, 0.45, 0.68, 1.26);
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 10); wg.rotateZ(Math.PI / 2); geos.push(wg);
  const wheels = [[-0.8, 0.85], [0.8, 0.85], [-0.8, -0.85], [0.8, -0.85]].map(([x, z]) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.36, z); const w = new THREE.Mesh(wg, mats.wheel); w.castShadow = true; pivot.add(w); car.add(pivot);
    return { pivot, w, front: z > 0 };
  });
  return { car, body, wheels };
}

function scatter(rand, count, minR, maxR, avoid) {
  const out = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const a = rand() * Math.PI * 2; const r = minR + rand() * (maxR - minR);
    const x = Math.sin(a) * r; const z = Math.cos(a) * r;
    if (avoid(x, z) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 3.2)) continue;
    out.push({ x, z, s: 0.75 + rand() * 0.6, rot: rand() * Math.PI });
  }
  return out;
}

const keepClear = (x, z) => (Math.abs(x) < 8 && Math.abs(z - WORD_Z) < 3.5) || Math.hypot(x - START.x, z - START.z) < 4 || Math.hypot(x, z) < 4.5;

function buildProps(THREE, scene, mats, geos, rand) {
  const colliders = [];
  const trunkG = new THREE.CylinderGeometry(0.18, 0.26, 1.2, 6); const leafG = new THREE.IcosahedronGeometry(1.15, 0); const leafG2 = new THREE.ConeGeometry(1.1, 2.2, 6);
  const rockG = new THREE.DodecahedronGeometry(0.8, 0); const patchG = new THREE.CircleGeometry(1, 20); const bushG = new THREE.IcosahedronGeometry(1, 0);
  geos.push(trunkG, leafG, leafG2, rockG, patchG, bushG);
  const add = (g, mat, x, y, z, s, rot = 0, shadow = true) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = rot; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; };
  scatter(rand, 16, 9, ISLAND_R - 2, keepClear).forEach((t, i) => {
    add(trunkG, mats.trunk, t.x, 0.6 * t.s, t.z, t.s);
    if (i % 3) add(leafG, i % 2 ? mats.leaf : mats.leaf2, t.x, 1.9 * t.s, t.z, t.s, t.rot);
    else add(leafG2, mats.leaf2, t.x, 2.1 * t.s, t.z, t.s, t.rot);
    colliders.push({ x: t.x, z: t.z, r: 0.45 * t.s });
  });
  scatter(rand, 11, 6, ISLAND_R - 1, keepClear).forEach((r) => {
    const m = add(rockG, mats.rock, r.x, 0.3 * r.s, r.z, r.s, r.rot); m.scale.y *= 0.7;
    colliders.push({ x: r.x, z: r.z, r: 0.75 * r.s });
  });
  scatter(rand, 9, 5, ISLAND_R - 4, keepClear).forEach((p) => {        /* a patch of ground with a clump of bushes on it */
    const m = add(patchG, mats.patch, p.x, 0.015, p.z, 1.3 + p.s, 0, false); m.rotation.x = -Math.PI / 2;
    for (let k = 0; k < 4; k++) {
      const a = p.rot + k * 1.7; const b = add(bushG, k % 2 ? mats.leaf : mats.leaf2, p.x + Math.sin(a) * 0.8, 0.25, p.z + Math.cos(a) * 0.8, 0.45 + ((k * 37) % 10) / 30, a);
      b.scale.y *= 0.7;
    }
  });
  return colliders;
}

function buildScene(THREE, ctx) {
  const scene = new THREE.Scene(); const geos = []; const mats = makeMaterials(THREE);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 200);
  const groundG = new THREE.CircleGeometry(ISLAND_R, 72); geos.push(groundG);
  const ground = new THREE.Mesh(groundG, mats.ground); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const colliders = buildProps(THREE, scene, mats, geos, rng(23));
  const carParts = buildCar(THREE, mats, geos); scene.add(carParts.car);
  const cubes = makeCubes(WORD, WORD_Z);
  const cubeG = new THREE.BoxGeometry(CUBE * 0.97, CUBE * 0.97, CUBE * 0.97); geos.push(cubeG);
  const blocks = new THREE.InstancedMesh(cubeG, mats.block, cubes.length);
  blocks.castShadow = true; blocks.receiveShadow = true; blocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); blocks.frustumCulled = false; scene.add(blocks);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.castShadow = !ctx.mini; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.5);
  scene.add(sun, sun.target, hemi);
  return { scene, camera, geos, mats, colliders, carParts, cubes, blocks, sun, hemi, dummy: new THREE.Object3D(), camPos: new THREE.Vector3(), look: new THREE.Vector3() };
}

function applyColors(THREE, sc, c, mix) {
  const p = worldPalette(c, mix);
  sc.scene.background = new THREE.Color(p.sky);
  Object.entries(sc.mats).forEach(([k, m]) => { if (p[k]) m.color.set(p[k]); });
  sc.hemi.groundColor.set(p.ground); sc.sun.color.set(mix('#FFFFFF', c.accent, 0.08));
}

/* ------------------------------------------------------------------ drawing the simulation */
function syncMeshes(sc, car) {
  const { car: g, body, wheels } = sc.carParts;
  g.position.set(car.x, 0, car.z); g.rotation.y = car.heading;
  body.rotation.set(car.pitch, 0, car.roll);
  wheels.forEach((w) => { w.w.rotation.x = car.wheel; w.pivot.rotation.y = w.front ? -car.steer * 0.5 : 0; });
  const d = sc.dummy;
  sc.cubes.forEach((c, i) => { d.position.set(...c.p); d.rotation.set(...c.r); d.updateMatrix(); sc.blocks.setMatrixAt(i, d.matrix); });
  sc.blocks.instanceMatrix.needsUpdate = true;
}

function camTarget(sc, car, out) {
  return out.set(car.x + car.vx * LEAD, 0, car.z + car.vz * LEAD);
}

/* returns how far the camera still has to travel */
function followCamera(sc, car, dt, snap, zoom = 1) {
  const t = camTarget(sc, car, new sc.look.constructor());
  const k = snap ? 1 : 1 - Math.exp(-dt * CAM_FOLLOW);
  const gap = sc.look.distanceTo(t);
  sc.look.lerp(t, k);
  sc.camera.position.set(sc.look.x + CAM_OFFSET[0] * zoom, CAM_OFFSET[1] * zoom, sc.look.z + CAM_OFFSET[2] * zoom);
  sc.camera.lookAt(sc.look);
  sc.sun.position.set(sc.look.x - 8, 20, sc.look.z + 6); sc.sun.target.position.copy(sc.look);
  return gap;
}

function sizeCamera(sc, w, h) {
  sc.camera.aspect = w / h;
  sc.camera.fov = w / h < 1 ? 58 : w < 400 ? 48 : 40;
  sc.camera.updateProjectionMatrix();
}

/* the intro at time t (s): how high the car still is (a decaying bounce on its springs) and how far out the camera sits */
function introPose(t) {
  if (t >= DROP.end) return { y: 0, zoom: 1, done: t * 1000 >= DOLLY.ms };
  const y = DROP.h * Math.exp(-DROP.decay * t) * Math.abs(Math.cos(t * Math.PI * DROP.bounce));
  const u = Math.min(1, (t * 1000) / DOLLY.ms);
  return { y, zoom: 1 + (DOLLY.from - 1) * (1 - u) ** 3, done: false };
}

/* ------------------------------------------------------------------ run */
function run(stage, ctx, THREE, renderer, dom) {
  dom.root.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const sc = buildScene(THREE, ctx);
  applyColors(THREE, sc, ctx.colors, ctx.mix);
  const car = makeCar(START.x, START.z, START.heading);
  const keys = new Set(); const pad = { x: 0, y: 0, on: false };
  const s = { speed: ctx.speed, raf: 0, last: 0, acc: 0, awake: 0, camGap: 0, visible: true, destroyed: false, t: 0, knocked: 0,
    intro: ctx.reduced || ctx.mini ? Infinity : 0 };

  const input = () => ({
    throttle: Math.max(-1, Math.min(1, (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0) - pad.y)),
    steer: Math.max(-1, Math.min(1, (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0) + pad.x)),
    drift: keys.has('drift'),
  });
  const physics = (inp, dt) => { stepCar(car, inp, dt, sc.colliders, LIMIT_R); s.awake = stepCubes(sc.cubes, car, dt); };
  const draw = (dt, snap) => {
    const pose = introPose(s.intro);
    syncMeshes(sc, car); sc.carParts.car.position.y = pose.y; s.camGap = followCamera(sc, car, dt, snap, pose.zoom);
    renderer.render(sc.scene, sc.camera); ctx.frames.count++;
    const k = knockedCount(sc.cubes); if (k !== s.knocked) { s.knocked = k; dom.count.textContent = `${k} knocked over`; }
  };
  const miniPilot = (dt) => {
    s.t += dt * MINI_RATE; const a = s.t;
    const nx = Math.sin(a) * MINI_RADIUS; const nz = Math.cos(a) * MINI_RADIUS - 2;
    car.vx = (nx - car.x) / Math.max(dt, 1e-3); car.vz = (nz - car.z) / Math.max(dt, 1e-3);
    car.x = nx; car.z = nz; car.heading = a + Math.PI / 2; car.wheel += dt * 8; car.steer = 0.4;
  };
  const busy = () => !introPose(s.intro).done || keys.size > 0 || pad.on || car.speed > REST_SPEED || s.awake > 0 || s.camGap > 0.01;

  const step = (now) => {
    const dt = Math.min(MAX_DT, (now - (s.last || now)) / 1000) * s.speed; s.last = now;
    if (ctx.mini) miniPilot(dt);
    else {
      s.intro += dt; s.acc += dt; const inp = input(); while (s.acc >= STEP) { physics(inp, STEP); s.acc -= STEP; } }
    draw(dt, false);
    if (!ctx.mini && !busy()) { car.vx = 0; car.vz = 0; car.speed = 0; s.raf = 0; return; }
    s.raf = requestAnimationFrame(step);
  };
  const canRun = () => !ctx.reduced && s.visible && !document.hidden && !s.destroyed;
  const kick = () => { if (s.raf || !canRun()) return; s.last = 0; s.raf = requestAnimationFrame(step); };
  const stop = () => { cancelAnimationFrame(s.raf); s.raf = 0; };
  const sync = () => (canRun() ? kick() : stop());

  /* motion off: a key press jumps the car on by a short drive and lets every cube come to rest before one still frame */
  const jump = (inp) => {
    for (let i = 0; i < STILL_STEPS.drive; i++) physics(inp, STEP * 2);
    car.vx = 0; car.vz = 0;
    for (let i = 0; i < STILL_STEPS.settle && sc.cubes.some((c) => !c.asleep); i++) physics({ throttle: 0, steer: 0, drift: false }, STEP * 2);
    draw(0, true);
  };
  const reset = () => { resetCubes(sc.cubes); Object.assign(car, makeCar(START.x, START.z, START.heading)); s.awake = 0; draw(0, true); };
  const intro = () => { if (ctx.reduced || ctx.mini) return; s.intro = 0; reset(); kick(); };

  const resize = () => {
    const w = Math.max(1, stage.clientWidth); const h = Math.max(1, stage.clientHeight);
    renderer.setSize(w, h, false); sizeCamera(sc, w, h);
    if (!s.raf) draw(0, true);
  };
  const inputs = wireInput(ctx, dom, { keys, pad, kick, jump, reset, input });
  const ro = new ResizeObserver(resize); ro.observe(stage);
  const io = new IntersectionObserver((en) => { s.visible = en[0].isIntersecting; sync(); });
  io.observe(stage);
  document.addEventListener('visibilitychange', sync);
  resize(); sync(); intro();

  return {
    replay() { if (ctx.mini) { reset(); kick(); } else if (ctx.reduced) reset(); else intro(); },
    setSpeed(v) { s.speed = v; },
    setColors(c) { applyColors(THREE, sc, c, ctx.mix); if (!s.raf) draw(0, true); },
    state: () => ({ webgl: true, running: s.raf !== 0, focused: document.activeElement === dom.root, car: [+car.x.toFixed(2), +car.z.toFixed(2)],
      heading: +car.heading.toFixed(3), intro: Number.isFinite(s.intro) ? +Math.min(s.intro, DROP.end).toFixed(2) : 'off', speed: +car.speed.toFixed(3), keys: [...keys], awake: s.awake, knocked: knockedCount(sc.cubes),
      cubes: sc.cubes.length, touchPad: dom.root.classList.contains('is-touch') }),
    destroy() {
      s.destroyed = true; stop(); ro.disconnect(); io.disconnect(); inputs.off();
      document.removeEventListener('visibilitychange', sync);
      sc.geos.forEach((g) => g.dispose()); Object.values(sc.mats).forEach((m) => m.dispose());
      sc.blocks.dispose(); sc.sun.dispose(); sc.hemi.dispose();
      renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss();
      cleanupDom(stage, dom);
    },
  };
}

/* ------------------------------------------------------------------ input: keys while focused, the touch pad, reset */
function wireInput(ctx, dom, { keys, pad, kick, jump, reset, input }) {
  const root = dom.root;
  const setHint = (mode) => { dom.hint.innerHTML = hintHtml(root.classList.contains('is-touch') ? 'touch' : mode); };
  const down = (e) => {
    const k = KEYS[e.code]; if (!k || e.target !== root) return;
    e.preventDefault();                                   /* only while the world has focus, so arrows never scroll the page */
    if (ctx.reduced) { if (k !== 'drift') { keys.add(k); jump(input()); keys.delete(k); } return; }
    keys.add(k); kick();
  };
  const up = (e) => { const k = KEYS[e.code]; if (k) { keys.delete(k); if (e.target === root) e.preventDefault(); } };
  const focus = () => setHint('focused');
  const blur = () => { keys.clear(); setHint('idle'); };
  const press = (e) => {
    if (e.pointerType === 'touch' && !root.classList.contains('is-touch')) { root.classList.add('is-touch'); setHint('touch'); }
    if (!e.target.closest('button, .fxdw-pad')) root.focus({ preventScroll: true });
  };
  const padMove = (e) => {
    const r = dom.pad.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / PAD_R; let y = (e.clientY - r.top - r.height / 2) / PAD_R;
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    pad.x = x; pad.y = y;
    dom.pad.style.setProperty('--jx', `${x * PAD_R * 0.6}px`); dom.pad.style.setProperty('--jy', `${y * PAD_R * 0.6}px`);
  };
  const padDown = (e) => { e.preventDefault(); try { dom.pad.setPointerCapture(e.pointerId); } catch { /* synthetic pointers cannot be captured */ } pad.on = true; padMove(e); if (!ctx.reduced) kick(); };
  const padDrag = (e) => { if (pad.on) padMove(e); };
  const padUp = () => {
    if (!pad.on) return;
    if (ctx.reduced) jump(input());
    pad.on = false; pad.x = 0; pad.y = 0; dom.pad.style.setProperty('--jx', '0px'); dom.pad.style.setProperty('--jy', '0px');
  };
  const clickReset = () => { reset(); root.focus({ preventScroll: true }); };
  const list = [[root, 'keydown', down], [root, 'keyup', up], [root, 'focus', focus], [root, 'blur', blur], [root, 'pointerdown', press],
    [dom.pad, 'pointerdown', padDown], [dom.pad, 'pointermove', padDrag], [dom.pad, 'pointerup', padUp], [dom.pad, 'pointercancel', padUp],
    [dom.reset, 'click', clickReset]];
  list.forEach(([el, t, f]) => el.addEventListener(t, f));
  return { off() { list.forEach(([el, t, f]) => el.removeEventListener(t, f)); } };
}
