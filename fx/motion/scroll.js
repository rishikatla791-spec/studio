/* fx/motion/scroll.js: the page's scroll instrument, and progress through elements.
 *
 *   import { smoothScroll, track } from './scroll.js';
 *   const page = smoothScroll({ tau: 0.125 });   // wheel only: touch, keys, scrollbar and find-in-page stay native
 *   page.tau = 0.167;                            // live: the whole page scrolls heavier or lighter
 *   page.y, page.velocity                        // velocity in px/s, smoothed, the same at 60 and 120 Hz
 *   page.to(y); page.on((page) => ...); page.destroy();
 *   const stop = track(el, { mode: 'pin', tau: 0.09 }, (p, raw) => ...);   // p from 0 to 1
 *
 * Numbers (motion-physics.md a6, e1; sites-craft.md): reading sites smooth the wheel with tau 125 to 167 ms
 * (darkroom 125, Lenis 167); a scrub that carries meaning uses 80 to 120 ms; never over 300 ms; nobody smooths
 * touch. Reduced motion turns the smoothing off. A nested area that can still scroll keeps its own wheel. */

import { clamp, damp } from './smooth.js';
import { ticker } from './ticker.js';

const LINE_PX = 100 / 3;            /* Firefox reports lines: three lines per notch is about 100 px, like Chrome */
const VELOCITY_TAU = 0.1;           /* smoothing for the velocity that reactions read */
const REST_PX = 0.5;

const reducedQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const prefersReduced = () => !!(reducedQuery && reducedQuery.matches);

function wheelDelta(e) {
  if (e.deltaMode === 1) return e.deltaY * LINE_PX;
  if (e.deltaMode === 2) return e.deltaY * window.innerHeight;
  return e.deltaY;
}

/* true when something under the pointer can still scroll this way, or asks to keep native scrolling */
function nestedCanScroll(start, dy) {
  for (let el = start; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.hasAttribute && el.hasAttribute('data-native-scroll')) return true;
    if (el.tagName === 'DIALOG' && el.open) return true;
    const style = getComputedStyle(el);
    if (!/(auto|scroll|overlay)/.test(style.overflowY) || el.scrollHeight <= el.clientHeight + 1) continue;
    if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
    if (dy < 0 && el.scrollTop > 0) return true;
  }
  return false;
}

let instance = null;

/* one smoother per page; calling again returns the same instrument with the new tau */
export function smoothScroll({ tau = 0.125 } = {}) {
  if (instance) { instance.tau = tau; return instance; }
  const listeners = new Set();
  const root = document.documentElement;
  let current = window.scrollY;
  let target = current;
  let lastY = current;
  let velocity = 0;
  let ours = false;
  let wheelOff = null;
  const maxScroll = () => Math.max(0, root.scrollHeight - window.innerHeight);

  const onWheel = (e) => {
    if (prefersReduced() || e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const dy = wheelDelta(e);
    if (nestedCanScroll(e.target, dy)) return;
    e.preventDefault();
    if (!wheelOff) { current = window.scrollY; target = current; }
    target = clamp(target + dy, 0, maxScroll());
    if (!wheelOff) wheelOff = ticker.add(glide);
  };
  const glide = (dt) => {
    current = damp(current, target, api.tau, dt);
    if (Math.abs(target - current) < REST_PX) current = target;
    ours = true;
    window.scrollTo(0, current);
    if (current === target && wheelOff) { wheelOff(); wheelOff = null; }
  };
  const onScroll = () => {
    if (ours) { ours = false; return; }
    if (!wheelOff) { current = window.scrollY; target = current; }
  };
  const sample = (dt) => {
    const y = window.scrollY;
    velocity = damp(velocity, (y - lastY) / dt, VELOCITY_TAU, dt);
    lastY = y;
    listeners.forEach((fn) => fn(api));
  };
  let sampleOff = null;

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('scroll', onScroll, { passive: true });

  const api = {
    tau,
    get y() { return window.scrollY; },
    get target() { return target; },
    get velocity() { return velocity; },
    to(y) {
      target = clamp(y, 0, maxScroll());
      if (prefersReduced()) { window.scrollTo(0, target); return; }
      current = window.scrollY;
      if (!wheelOff) wheelOff = ticker.add(glide);
    },
    on(fn) {
      listeners.add(fn);
      if (!sampleOff) { lastY = window.scrollY; sampleOff = ticker.add(sample); }
      return () => {
        listeners.delete(fn);
        if (!listeners.size && sampleOff) { sampleOff(); sampleOff = null; velocity = 0; }
      };
    },
    destroy() {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onScroll);
      if (wheelOff) wheelOff();
      if (sampleOff) sampleOff();
      listeners.clear();
      instance = null;
    },
  };
  instance = api;
  return api;
}

/* progress of an element through the viewport, smoothed with tau (0 = raw):
 *   mode 'cover': 0 when its top enters the bottom of the screen, 1 when its bottom leaves the top
 *   mode 'pin':   0 when its top reaches the top, 1 when its bottom reaches the bottom (a sticky track)
 *   mode 'enter': 0 when its top enters, 1 when its top reaches the top
 * Pass a station's clock as `clock` so the smoothing follows Tune's speed and stops while the station sleeps. */
export function track(el, { mode = 'cover', tau = 0, clock = ticker } = {}, onProgress) {
  let top = 0;
  let height = 1;
  let smoothed = null;
  const measure = () => {
    const r = el.getBoundingClientRect();
    top = r.top + window.scrollY;
    height = r.height;
  };
  const raw = () => {
    const y = window.scrollY;
    const vh = window.innerHeight;
    if (mode === 'pin') return clamp((y - top) / Math.max(1, height - vh), 0, 1);
    if (mode === 'enter') return clamp((y + vh - top) / vh, 0, 1);
    return clamp((y + vh - top) / (height + vh), 0, 1);
  };
  const frame = (dt) => {
    const r = raw();
    smoothed = smoothed === null || !(tau > 0) || prefersReduced() ? r : damp(smoothed, r, tau, dt);
    onProgress(smoothed, r);
  };
  let off = null;
  const run = (on) => {
    if (on && !off) { measure(); off = clock.add(frame); }
    if (!on && off) { off(); off = null; frame(1); }
  };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
  if (ro) ro.observe(el);
  /* only tick while the element is within half a screen of the viewport */
  const io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([entry]) => run(entry.isIntersecting), { rootMargin: '50% 0px' })
    : null;
  if (io) io.observe(el); else run(true);
  window.addEventListener('resize', measure, { passive: true });
  measure();
  frame(1);
  return () => {
    run(false);
    if (io) io.disconnect();
    if (ro) ro.disconnect();
    window.removeEventListener('resize', measure);
  };
}
