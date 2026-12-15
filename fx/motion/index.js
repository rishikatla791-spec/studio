/* fx/motion/index.js: the studio motion core in one import.
 *
 *   import { createSpring, ease, cssLinear, PRESETS, damp, track, smoothScroll, pointer, createClock } from './fx/motion/index.js';
 *
 * Every number behind these comes from references/motion-research/ (motion-physics.md for the physics,
 * sites-craft.md and sites-3d.md for what the best sites measure). Effects in the motion library must use these,
 * never ad hoc eases, so the studio has one motion voice. */

export { ticker, createClock, createManualSource, wait, MAX_DT } from './ticker.js';
export {
  clamp, lerp, mapRange, damp, lerpToTau, smoothstep, smootherstep, dwellPosition,
  project, rubber, nearestSnap, createVelocityTracker,
} from './smooth.js';
export {
  PRESETS, resolve, solve, progressAt, settleTime, reachTime, overshoot, ease, cssLinear, createSpring,
} from './spring.js';
export { createFollower, secondOrderConstants, secondOrderStep } from './follow.js';
export { pointer } from './pointer.js';
export { smoothScroll, track, prefersReduced } from './scroll.js';
