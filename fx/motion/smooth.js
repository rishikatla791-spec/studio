/* fx/motion/smooth.js: the small maths every effect shares. Numbers come from
 * references/motion-research/motion-physics.md (sections a6, d, e, f). All functions are pure except the
 * velocity tracker, which keeps a private window of samples.
 *
 *   damp(x, target, tau, dt)        first-order smoothing that is the same at 60 and 120 Hz (Lenis's damp)
 *   lerpToTau(0.1)                  a per-frame lerp as a time constant: 0.1 at 60 fps is 158 ms
 *   smootherstep(a, b, x)           6t^5 - 15t^4 + 10t^3: windows that hand over without a kink
 *   dwellPosition(p, steps, .22)    a scroll story that holds still on every step (no scroll-snap)
 *   project(v)                      where a flick coasts to (iOS normal deceleration, 0.998 per ms)
 *   rubber(overdrag, size)          iOS-style rubber band past a bound: it keeps giving, never a hard stop
 *   createVelocityTracker()         release velocity from the last 100 ms, zero after 40 ms still (AOSP) */

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function mapRange(v, inLo, inHi, outLo, outHi, clamped = true) {
  const t = (v - inLo) / (inHi - inLo);
  return lerp(outLo, outHi, clamped ? clamp(t, 0, 1) : t);
}

/* exponential smoothing toward target with time constant tau (seconds); tau 0 snaps */
export function damp(current, target, tau, dt) {
  if (!(tau > 0)) return target;
  return target + (current - target) * Math.exp(-dt / tau);
}

/* a per-frame lerp factor at a given frame rate, as a time constant in seconds */
export const lerpToTau = (factor, fps = 60) => -1 / (fps * Math.log(1 - factor));

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/* progress 0..1 over a story of `steps` steps -> a step position 0..steps-1 that rests on each step:
 * every transition holds still for `dwell` of its length at both ends (22% is the studio default) */
export function dwellPosition(progress, steps, dwell = 0.22) {
  if (steps <= 1) return 0;
  const p = clamp(progress, 0, 1) * (steps - 1);
  const k = Math.min(Math.floor(p), steps - 2);
  return k + smootherstep(dwell, 1 - dwell, p - k);
}

/* the distance a flick coasts before it stops; velocity in px/s, rate per millisecond */
export const project = (velocity, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate);

/* how far content follows a drag past its bound; never more than `dimension` */
export function rubber(overdrag, dimension = 800, constant = 0.55) {
  const x = Math.abs(overdrag);
  return Math.sign(overdrag) * (1 - 1 / ((x * constant) / dimension + 1)) * dimension;
}

/* nearest allowed resting point to where a release would coast */
export function nearestSnap(position, velocity, snaps, rate = 0.998) {
  const landing = position + project(velocity, rate);
  return snaps.reduce((best, s) => (Math.abs(s - landing) < Math.abs(best - landing) ? s : best), snaps[0]);
}

/* least-squares slope of the last `horizon` ms of samples, in px/s; zero once still for `stopAfter` ms */
export function createVelocityTracker({ horizon = 100, stopAfter = 40 } = {}) {
  let samples = [];
  const slope = (key, pts) => {
    const n = pts.length;
    const mt = pts.reduce((s, p) => s + p.t, 0) / n;
    const mv = pts.reduce((s, p) => s + p[key], 0) / n;
    let num = 0;
    let den = 0;
    for (const p of pts) { num += (p.t - mt) * (p[key] - mv); den += (p.t - mt) ** 2; }
    return den > 0 ? (num / den) * 1000 : 0;
  };
  return {
    push(t, x, y = 0) {
      samples = samples.filter((s) => t - s.t <= horizon);
      samples.push({ t, x, y });
    },
    velocity(now) {
      const last = samples[samples.length - 1];
      if (!last || samples.length < 2 || now - last.t > stopAfter) return { vx: 0, vy: 0 };
      const pts = samples.filter((s) => last.t - s.t <= horizon);
      return pts.length < 2 ? { vx: 0, vy: 0 } : { vx: slope('x', pts), vy: slope('y', pts) };
    },
    reset() { samples = []; },
  };
}
