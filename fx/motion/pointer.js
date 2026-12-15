/* fx/motion/pointer.js: one shared pointer for the page: where it is, how fast it moves, whether it can hover.
 *
 *   import { pointer } from './pointer.js';
 *   pointer.x, pointer.y          last client position (centre of the screen until the pointer moves)
 *   pointer.velocity()            { vx, vy } in px/s over the last 100 ms, zero after 40 ms still
 *   pointer.speed()               length of that velocity
 *   pointer.fine                  true on a mouse or trackpad (hover is real), false on touch
 *   pointer.local(el)             { x, y } from 0 to 1 inside an element, and whether the pointer is over it
 *
 * Effects read velocity so a flick and a crawl feel different (motion-physics.md d7, f2). */

import { createVelocityTracker } from './smooth.js';

const tracker = createVelocityTracker({ horizon: 100, stopAfter: 40 });
const state = { x: 0, y: 0, moved: false, type: 'mouse', down: false };
let bound = false;

function onMove(e) {
  state.x = e.clientX;
  state.y = e.clientY;
  state.moved = true;
  state.type = e.pointerType || 'mouse';
  tracker.push(e.timeStamp, e.clientX, e.clientY);
}

function bind() {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  state.x = window.innerWidth / 2;
  state.y = window.innerHeight / 2;
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', (e) => { state.down = true; onMove(e); }, { passive: true });
  window.addEventListener('pointerup', () => { state.down = false; }, { passive: true });
  window.addEventListener('pointercancel', () => { state.down = false; }, { passive: true });
}

const now = () => (typeof performance === 'undefined' ? 0 : performance.now());
const fineQuery = typeof matchMedia === 'function' ? matchMedia('(hover: hover) and (pointer: fine)') : null;

export const pointer = Object.freeze({
  get x() { bind(); return state.x; },
  get y() { bind(); return state.y; },
  get moved() { bind(); return state.moved; },
  get down() { bind(); return state.down; },
  get type() { return state.type; },
  get fine() { return fineQuery ? fineQuery.matches : false; },
  velocity(at = now()) { bind(); return tracker.velocity(at); },
  speed(at = now()) { const { vx, vy } = tracker.velocity(at); return Math.hypot(vx, vy); },
  local(el) {
    bind();
    const r = el.getBoundingClientRect();
    const x = (state.x - r.left) / (r.width || 1);
    const y = (state.y - r.top) / (r.height || 1);
    return { x, y, inside: x >= 0 && x <= 1 && y >= 0 && y <= 1 };
  },
  bind,
});
