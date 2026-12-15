/* fx/motion/ticker.js: one requestAnimationFrame loop for everything that moves in the studio.
 *
 *   import { ticker, createClock } from './ticker.js';
 *   const off = ticker.add((dt, now) => { ... });   // dt in seconds, never more than MAX_DT
 *   const clock = createClock();                     // a station's own clock
 *   clock.scale = 0.25;                              // slow motion for everything on this clock
 *   clock.paused = true; clock.step(1 / 60);         // freeze, then advance one frame at a time
 *
 * Why one loop: springs, scroll and pointer all read the same frame time, so they stay in step, and a hidden
 * tab or a long stall never makes anything jump, because dt is capped. Clocks are mutable on purpose: a
 * station's speed and pause are live controls that every animation on that clock must see at once. */

export const MAX_DT = 1 / 20;

const subscribers = new Set();
let frameId = 0;
let lastTime = 0;

function frame(now) {
  const dt = lastTime ? Math.min((now - lastTime) / 1000, MAX_DT) : 1 / 60;
  lastTime = now;
  for (const fn of Array.from(subscribers)) fn(dt, now);
  if (subscribers.size) {
    frameId = requestAnimationFrame(frame);
  } else {
    frameId = 0;
    lastTime = 0;
  }
}

/* the page's one loop; it only runs while something is subscribed */
export const ticker = Object.freeze({
  add(fn) {
    subscribers.add(fn);
    if (!frameId && typeof requestAnimationFrame === 'function') frameId = requestAnimationFrame(frame);
    return () => { subscribers.delete(fn); };
  },
  get size() { return subscribers.size; },
});

/* a clock that runs on a source (the ticker by default) with its own speed, pause and single-frame step.
 * A paused clock lets go of its source, so a page whose stations are all off screen runs no frames at all. */
export function createClock(source = ticker) {
  const subs = new Set();
  let off = null;
  let paused = false;
  const run = (dt, now) => { for (const fn of Array.from(subs)) fn(dt, now); };
  const attach = () => { if (!off && !paused && subs.size) off = source.add((dt, now) => run(dt * clock.scale, now)); };
  const detach = () => { if (off) { off(); off = null; } };
  const clock = {
    scale: 1,
    get paused() { return paused; },
    set paused(value) { paused = Boolean(value); if (paused) detach(); else attach(); },
    add(fn) {
      subs.add(fn);
      attach();
      return () => {
        subs.delete(fn);
        if (!subs.size) detach();
      };
    },
    step(dt = 1 / 60) { run(dt, typeof performance === 'undefined' ? 0 : performance.now()); },
    get size() { return subs.size; },
  };
  return clock;
}

/* run fn after `seconds` of this clock's time (so staggers obey slow motion and pause); returns cancel */
export function wait(clock, seconds, fn) {
  let elapsed = 0;
  let off = null;
  if (seconds <= 0) { fn(); return () => {}; }
  off = clock.add((dt) => {
    elapsed += dt;
    if (elapsed < seconds) return;
    off();
    off = null;
    fn();
  });
  return () => { if (off) { off(); off = null; } };
}

/* a source you advance by hand: for tests, recordings and frame-by-frame inspection */
export function createManualSource() {
  const subs = new Set();
  let now = 0;
  return {
    add(fn) { subs.add(fn); return () => { subs.delete(fn); }; },
    step(dt) { now += dt * 1000; for (const fn of Array.from(subs)) fn(dt, now); },
    get size() { return subs.size; },
  };
}
