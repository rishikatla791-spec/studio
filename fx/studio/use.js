/* fx/studio/use.js: put one motion from the motion room on any site, without the studio's station UI.
 *
 *   import { useMotion } from './fx/studio/use.js';
 *   const m = await useMotion(document.querySelector('#products'), 'liquid-transition', {
 *     params: { duration: 0.9 },             // any of the effect's params (Tune shows them; Copy these numbers)
 *     variant: 'calm',                       // or start from one of its three variants
 *     content: { products: [...] },          // your own words and items, when the effect takes them
 *   });
 *   m.update({ duration: 1.1 }); m.destroy();
 *
 * Colours and fonts come from the host element's look (data-palette and data-type on it or an ancestor), so the
 * same motion takes on each project's own look. */

import * as motion from '../motion/index.js';
import { need } from '../core.js';
import { defaultsOf } from './station.js';

const BASE = new URL('../../', import.meta.url);
const loadedCss = new Set();

function ensureCss(href) {
  if (loadedCss.has(href)) return;
  loadedCss.add(href);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
}

export async function useMotion(host, id, { params = {}, variant = null, content = null, phone = null, page = null } = {}) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error(`Not a motion name: ${id}`);
  const mod = await import(new URL(`effects/${id}.js`, import.meta.url).href);
  if (!mod.meta || typeof mod.mount !== 'function') throw new Error(`${id} is not a motion-room effect`);
  if (mod.meta.styles) ensureCss(new URL(`effects/${id}.css`, import.meta.url).href);
  const start = { ...defaultsOf(mod.meta), ...(variant ? mod.meta.variants[variant] : {}), ...params };
  const clock = motion.createClock();
  const controller = new AbortController();
  const layer = document.createElement('div');
  layer.className = 'st-layer';
  layer.style.cssText = 'position:absolute;inset:0';
  let outer = layer;
  if (mod.meta.stage && mod.meta.stage.track) {
    /* a page-scale scroll story: the same track and sticky frame the motion room gives it */
    outer = document.createElement('div');
    outer.className = 'st-track';
    outer.style.cssText = `position:relative;height:${mod.meta.stage.track}`;
    const sticky = document.createElement('div');
    sticky.className = 'st-sticky';
    sticky.style.cssText = 'position:sticky;top:0;height:100svh;overflow:hidden';
    sticky.append(layer);
    outer.append(sticky);
  } else if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  host.append(outer);
  const ctx = {
    params: Object.freeze(start), clock, reduced: motion.prefersReduced(),
    phone: phone ?? matchMedia('(max-width: 600px)').matches, need, base: BASE.href, motion,
    page: page || motion.smoothScroll({ tau: 0.125 }), signal: controller.signal, content,
  };
  const handle = await mod.mount(layer, ctx);
  let current = ctx.params;
  /* sleep off screen like the motion room does */
  const io = new IntersectionObserver(([e]) => { clock.paused = !e.isIntersecting; }, { rootMargin: '25% 0px' });
  io.observe(host);
  return {
    meta: mod.meta,
    clock,
    get params() { return current; },
    update(next) { current = Object.freeze({ ...current, ...next }); if (handle.update) handle.update(current); },
    replay() { if (handle.replay) handle.replay(); },
    destroy() { io.disconnect(); controller.abort(); handle.destroy(); outer.remove(); },
  };
}
