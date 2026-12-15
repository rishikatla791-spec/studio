/* fx/motion/follow.js: second-order dynamics for anything that follows a moving target (a cursor, a camera, an
 * object trailing the pointer). Three numbers give it a character (sites-3d.md 8.2, point 7: Lusion runs every
 * follower this way with frequency 1 to 2.5 Hz, damping 0.5 to 0.85 and response 1.1 to 3):
 *   frequency  how fast it answers, in Hz
 *   damping    0 rings forever, under 1 overshoots, 1 and above settles without overshoot
 *   response   0 starts slowly, 1 starts at once, above 1 overshoots the target's own speed, below 0 winds up first
 * Unlike a spring retargeted every frame, it also reads the target's speed, so it can lead, match or trail it.
 * Semi-implicit Euler with a stability clamp (t3ssel8r, "Giving Personality to Procedural Animations", 2022).
 *
 *   const cam = createFollower([0, 0], { frequency: 1.2, damping: 0.8, response: 1.4, onUpdate: ([x, y]) => ... });
 *   cam.to([pointer.x, pointer.y]);   // every pointer move; it ticks until it rests */

import { ticker } from './ticker.js';

export function secondOrderConstants({ frequency = 1.5, damping = 0.7, response = 1 } = {}) {
  if (!(frequency > 0)) throw new Error('A follower needs a frequency above 0');
  const w = 2 * Math.PI * frequency;
  return Object.freeze({ k1: damping / (Math.PI * frequency), k2: 1 / (w * w), k3: (response * damping) / w, frequency, damping, response });
}

/* one axis, one step: returns the new [position, velocity] */
export function secondOrderStep(k, y, yd, x, xd, dt) {
  const k2 = Math.max(k.k2, (dt * dt) / 2 + (dt * k.k1) / 2, dt * k.k1);
  const ny = y + dt * yd;
  return [ny, yd + (dt * (x + k.k3 * xd - ny - k.k1 * yd)) / k2];
}

export function createFollower(initial = 0, options = {}) {
  const { clock = ticker, onUpdate, onRest, precision = 0.01 } = options;
  const vector = Array.isArray(initial);
  const n = vector ? initial.length : 1;
  const read = (v) => (vector ? Array.from(v) : v[0]);
  const load = (v) => (vector ? Array.from(v) : [v]);
  let k = secondOrderConstants(options);
  let y = load(initial);
  let yd = new Array(n).fill(0);
  let x = load(initial);
  let xp = load(initial);
  let off = null;

  const rest = () => {
    y = x.slice();
    yd.fill(0);
    if (off) { off(); off = null; }
    if (onUpdate) onUpdate(read(y), read(yd));
    if (onRest) onRest(read(y));
  };
  const tick = (dt) => {
    if (!(dt > 0)) return;
    let still = true;
    for (let i = 0; i < n; i += 1) {
      const xd = (x[i] - xp[i]) / dt;
      [y[i], yd[i]] = secondOrderStep(k, y[i], yd[i], x[i], xd, dt);
      if (Math.abs(x[i] - y[i]) > precision || Math.abs(yd[i]) > precision * 10 || xd !== 0) still = false;
    }
    xp = x.slice();
    if (still) { rest(); return; }
    if (onUpdate) onUpdate(read(y), read(yd));
  };

  return {
    get value() { return read(y); },
    get velocity() { return read(yd); },
    get target() { return read(x); },
    get moving() { return off !== null; },
    get config() { return k; },
    to(next) {
      x = load(next);
      if (!off) off = clock.add(tick);
      return this;
    },
    /* move there with no motion (first paint, reduced motion) */
    jump(next) {
      x = load(next);
      xp = x.slice();
      y = x.slice();
      yd.fill(0);
      if (off) { off(); off = null; }
      if (onUpdate) onUpdate(read(y), read(yd));
      return this;
    },
    configure(next) { k = secondOrderConstants({ frequency: k.frequency, damping: k.damping, response: k.response, ...next }); return this; },
    stop() { if (off) { off(); off = null; } },
    destroy() { if (off) { off(); off = null; } },
  };
}
