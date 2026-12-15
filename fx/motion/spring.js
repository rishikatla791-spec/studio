/* fx/motion/spring.js: the studio's springs. Closed-form damped harmonic motion with Apple-style parameters:
 * duration is the period of the undamped spring in seconds (Apple's "response"), bounce is 1 - damping ratio.
 * The shape depends only on bounce; duration only stretches time (motion-physics.md a2). Because the maths is
 * exact, a spring can be interrupted at any frame and sent somewhere else, keeping its speed (f1).
 *
 *   ease('soft')                     -> { duration, ease(p) } for GSAP or WAAPI, from rest
 *   cssLinear('lively')              -> { ms, easing: 'linear(...)' } for a CSS transition
 *   const s = createSpring(0, { preset: 'flick', onUpdate: (v) => ... });
 *   s.to(320, { velocity: 1800 });   -> from where it is, with its speed or the release speed
 *
 * Choosing (a4): bounce must be earned by momentum. Taps and page loads 0 to 0.1, throws 0.2, playful objects
 * 0.3, nothing in UI above 0.4. Never bounce text being read, opacity, colour or layout containers. */

import { clamp } from './smooth.js';
import { ticker } from './ticker.js';

/* motion-physics.md a3: one row per use, with its source there */
export const PRESETS = Object.freeze({
  snap: Object.freeze({ duration: 0.168, bounce: 0.1, use: 'switch thumbs, checkboxes, tab pills, small icons' }),
  ui: Object.freeze({ duration: 0.237, bounce: 0.1, use: 'menus, popovers, indicators, moves under 200 px' }),
  soft: Object.freeze({ duration: 0.5, bounce: 0, use: 'cards landing, sheets, shared elements, drag release' }),
  calm: Object.freeze({ duration: 0.468, bounce: 0.031, use: 'hero lines and masked words' }),
  stage: Object.freeze({ duration: 0.65, bounce: 0, use: 'full-screen media, page-level sheets, a hero product' }),
  lively: Object.freeze({ duration: 0.5, bounce: 0.15, use: 'toasts, chips, an indicator that should feel alive' }),
  playful: Object.freeze({ duration: 0.5, bounce: 0.3, use: 'badges, likes, a message arriving, a sticker' }),
  pop: Object.freeze({ duration: 0.222, bounce: 0.4, use: 'tiny pops under 48 px' }),
  heavy: Object.freeze({ duration: 0.85, bounce: 0, use: 'a big object: a full-bleed card, a product on a plinth' }),
  release: Object.freeze({ duration: 0.5, bounce: 0, use: 'after a drag, carrying the finger velocity' }),
  flick: Object.freeze({ duration: 0.5, bounce: 0.2, use: 'dismissing by a fast throw' }),
});

const MAX_BOUNCE = 0.9;

/* a preset name, or { preset, duration, bounce } -> frozen { duration, bounce, zeta, omega } */
export function resolve(config = 'soft') {
  const own = typeof config === 'string' ? {} : config || {};
  const name = typeof config === 'string' ? config : own.preset || 'soft';
  const base = PRESETS[name];
  if (!base) throw new Error(`Unknown spring preset: ${name}`);
  const duration = clamp(own.duration ?? base.duration, 0.02, 10);
  const bounce = clamp(own.bounce ?? base.bounce, 0, MAX_BOUNCE);
  return Object.freeze({ duration, bounce, zeta: 1 - bounce, omega: (2 * Math.PI) / duration });
}

/* displacement from the target and velocity at time t, released at displacement x0 with velocity v0 */
export function solve({ zeta, omega }, x0, v0, t) {
  if (zeta >= 1) {
    const b = v0 + omega * x0;
    const e = Math.exp(-omega * t);
    return { x: e * (x0 + b * t), v: e * (b - omega * (x0 + b * t)) };
  }
  const a = zeta * omega;
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const B = (v0 + a * x0) / wd;
  const e = Math.exp(-a * t);
  const c = Math.cos(wd * t);
  const s = Math.sin(wd * t);
  return { x: e * (x0 * c + B * s), v: e * ((B * wd - a * x0) * c - (a * B + x0 * wd) * s) };
}

/* 0 -> 1 from rest */
export const progressAt = (spring, t) => 1 + solve(spring, -1, 0, t).x;

const settleCache = new Map();
/* seconds until a from-rest spring stays within `tolerance` of its target (0.1% by default) */
export function settleTime(config = 'soft', tolerance = 0.001) {
  const sp = resolve(config);
  const key = `${sp.duration}|${sp.bounce}|${tolerance}`;
  if (settleCache.has(key)) return settleCache.get(key);
  let last = 0;
  const end = sp.duration * 20;
  const step = sp.duration / 2000;
  for (let t = 0; t < end; t += step) if (Math.abs(solve(sp, -1, 0, t).x) > tolerance) last = t;
  const seconds = last + step;
  settleCache.set(key, seconds);
  return seconds;
}

/* seconds until a from-rest spring first covers `fraction` of the move (0.9: where it looks done) */
export function reachTime(config = 'soft', fraction = 0.9) {
  const sp = resolve(config);
  const step = sp.duration / 2000;
  for (let t = 0; t < sp.duration * 20; t += step) if (progressAt(sp, t) >= fraction) return t;
  return settleTime(sp);
}

/* the largest overshoot of a from-rest spring, as a fraction of the move (0.046 for bounce 0.3) */
export function overshoot(config = 'soft') {
  const sp = resolve(config);
  if (sp.zeta >= 1) return 0;
  return Math.exp((-sp.zeta * Math.PI) / Math.sqrt(1 - sp.zeta * sp.zeta));
}

/* for GSAP (gsap.to(el, { y: 0, ...ease('soft') })) and WAAPI */
export function ease(config = 'soft') {
  const sp = resolve(config);
  const duration = settleTime(sp);
  return { duration, ease: (p) => (p >= 1 ? 1 : progressAt(sp, p * duration)) };
}

function simplify(points, tolerance) {
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [x0, y0] = points[i];
    const [x1, y1] = points[j];
    let worst = 0;
    let at = -1;
    for (let k = i + 1; k < j; k += 1) {
      const [x, y] = points[k];
      const err = Math.abs(y - (y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)));
      if (err > worst) { worst = err; at = k; }
    }
    if (worst > tolerance) { keep[at] = 1; stack.push([i, at], [at, j]); }
  }
  return points.filter((_, k) => keep[k]);
}

/* a CSS linear() easing and its duration in ms, accurate to `tolerance` of the true curve */
export function cssLinear(config = 'soft', tolerance = 0.0025) {
  const sp = resolve(config);
  const T = settleTime(sp);
  const samples = Array.from({ length: 1001 }, (_, i) => {
    const p = i / 1000;
    return [p, i === 1000 ? 1 : progressAt(sp, p * T)];
  });
  const pts = simplify(samples, tolerance);
  const body = pts.map(([p, v], i) => {
    if (i === 0) return '0';
    if (i === pts.length - 1) return '1';
    return `${+v.toFixed(3)} ${+(p * 100).toFixed(1)}%`;
  });
  return { ms: Math.round(T * 1000), easing: `linear(${body.join(', ')})` };
}

/* an interruptible spring value. precision is in the value's own units (px by default) */
export function createSpring(initial = 0, options = {}) {
  const { clock = ticker, onUpdate, onRest, precision = 0.01 } = options;
  let params = resolve(options);
  let value = initial;
  let velocity = 0;
  let target = initial;
  let x0 = 0;
  let v0 = 0;
  let t = 0;
  let off = null;

  const stop = () => { if (off) { off(); off = null; } };
  const settle = () => {
    value = target;
    velocity = 0;
    stop();
    if (onUpdate) onUpdate(value, velocity);
    if (onRest) onRest(value);
  };
  const tick = (dt) => {
    t += dt;
    const s = solve(params, x0, v0, t);
    value = target + s.x;
    velocity = s.v;
    if (Math.abs(s.x) < precision && Math.abs(s.v) < precision * 10) { settle(); return; }
    if (onUpdate) onUpdate(value, velocity);
  };

  return {
    get value() { return value; },
    get velocity() { return velocity; },
    get target() { return target; },
    get moving() { return off !== null; },
    get config() { return params; },
    /* send it to a new target from where it is now; velocity defaults to its current speed */
    to(next, { velocity: release } = {}) {
      target = next;
      x0 = value - next;
      v0 = release ?? velocity;
      t = 0;
      if (Math.abs(x0) < precision && Math.abs(v0) < precision * 10) { settle(); return this; }
      if (!off) off = clock.add(tick);
      return this;
    },
    /* jump with no motion (reduced motion, first paint) */
    set(next) {
      stop();
      value = next;
      target = next;
      velocity = 0;
      if (onUpdate) onUpdate(value, velocity);
      return this;
    },
    /* change the feel mid-flight: keeps position and speed, so nothing jumps */
    configure(next) {
      params = resolve({ preset: options.preset, duration: params.duration, bounce: params.bounce, ...next });
      if (off) { x0 = value - target; v0 = velocity; t = 0; }
      return this;
    },
    stop,
    destroy: stop,
  };
}
