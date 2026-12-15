/* fx/studio/station.js: one effect, live, in its own studio look, with its controls (README.md has the contract).
 *
 *   import { createStation } from './fx/studio/station.js';
 *   const st = await createStation(host, 'spring-switch', { number: '04.2', page });
 *   st.activate();   // mounts the effect (the page calls this when the station comes near the screen)
 *   st.sleep();      // pauses its clock off screen; st.deactivate() frees it (WebGL contexts are limited)
 */

import * as motion from '../motion/index.js';
import { need } from '../core.js';
import { openTune, refreshTune, closeTuneFor } from './tune.js';
import { createAnatomy } from './anatomy.js';
import { renderHow } from './how.js';
import { openPhone } from './phone.js';

const BASE = new URL('../../', import.meta.url);

export const CHAPTERS = Object.freeze({
  weight: 'Weight', reveals: 'Reveals', hand: 'The hand', springs: 'Springs',
  depth: 'Depth and light', transitions: 'Transitions', worlds: 'Worlds',
});

const sheets = new Set();
export function ensureStylesheet(href) {
  if (sheets.has(href)) return;
  sheets.add(href);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
}

export function ensureTypeSet(name) {
  const set = window.RK_TYPE_SETS && window.RK_TYPE_SETS[name];
  if (set && set.href) ensureStylesheet(set.href);
}

export const defaultsOf = (meta) => Object.freeze(Object.fromEntries((meta.params || []).map((p) => [p.key, p.value])));

/* the variant whose numbers all match, or null (a custom mix) */
export const matchVariant = (meta, params) =>
  (Object.entries(meta.variants || {}).find(([, v]) => Object.entries(v).every(([k, val]) => params[k] === val)) || [null])[0];

export function h(tag, attrs = {}, kids = []) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === false || v === null || v === undefined) return;
    if (k === 'text') node.textContent = v;
    else if (k === 'style') node.style.cssText = v;
    else node.setAttribute(k, v === true ? '' : v);
  });
  kids.filter(Boolean).forEach((kid) => node.append(kid));
  return node;
}

function variantButtons(meta, onPick) {
  const names = Object.keys(meta.variants || {});
  if (!names.length) return null;
  const group = h('div', { class: 'st-seg', role: 'group', 'aria-label': 'Variant' });
  names.forEach((name) => {
    const b = h('button', { type: 'button', 'data-variant': name, 'aria-pressed': 'false', text: name[0].toUpperCase() + name.slice(1) });
    b.addEventListener('click', () => onPick(name));
    group.append(b);
  });
  return group;
}

function buildFrame(meta, number) {
  const chapter = CHAPTERS[meta.chapter] || meta.chapter;
  const seen = (meta.seenIn || []).slice(0, 2).map((s) =>
    h('a', { class: 'st-seen', href: s.url, target: '_blank', rel: 'noopener', text: `Seen in ${s.site}` }));
  const head = h('header', { class: 'st-head' }, [
    h('div', { class: 'st-head-main' }, [
      h('p', { class: 'st-kicker', text: number ? `${number} · ${chapter}` : chapter }),
      h('h3', { class: 'st-title', id: `st-t-${meta.id}`, text: meta.title }),
      h('p', { class: 'st-means', text: meta.means }),
    ]),
    seen.length ? h('div', { class: 'st-seen-list' }, seen) : null,
  ]);
  const canvas = h('div', { class: 'st-canvas fx-host', 'data-fx': meta.id });
  const isTrack = !!(meta.stage && meta.stage.track);
  const stage = isTrack
    ? h('div', { class: 'st-track', style: `--track:${meta.stage.track}` }, [h('div', { class: 'st-sticky' }, [canvas])])
    : h('div', { class: 'st-stage', style: `--stage-h:${(meta.stage && meta.stage.height) || 'clamp(480px, 72svh, 760px)'}` }, [canvas]);
  const root = h('section', {
    class: `st${isTrack ? ' is-track' : ''}`, id: `fx-${meta.id}`, 'data-palette': meta.look.palette,
    'data-type': meta.look.type, 'aria-labelledby': `st-t-${meta.id}`, 'data-chapter-part': meta.chapter,
  }, [head, stage]);
  return { root, canvas, stage };
}

export async function createStation(host, id, { number = '', page = null, phone = false } = {}) {
  const mod = await import(new URL(`effects/${id}.js`, import.meta.url).href);
  const { meta } = mod;
  if (!meta || meta.id !== id || typeof mod.mount !== 'function') throw new Error(`fx/studio/effects/${id}.js does not follow the contract`);
  ensureTypeSet(meta.look.type);
  if (meta.styles) ensureStylesheet(new URL(`effects/${id}.css`, import.meta.url).href);

  const { root, canvas } = buildFrame(meta, number);
  const clock = motion.createClock();
  const defaults = defaultsOf(meta);
  const state = { params: defaults, variant: matchVariant(meta, defaults), reduced: motion.prefersReduced(), phone, active: false };
  const anatomy = createAnatomy(canvas, meta, () => state.params);
  let handle = null;
  let layer = null;
  let controller = null;

  const how = h('div', { class: 'st-how', id: `st-how-${id}`, hidden: true });
  const status = h('p', { class: 'st-status', role: 'status', 'aria-live': 'polite' });
  const seg = variantButtons(meta, (name) => station.pickVariant(name));
  const tuneBtn = h('button', { type: 'button', class: 'st-btn is-strong', 'aria-haspopup': 'dialog', text: 'Tune' });
  const howBtn = h('button', { type: 'button', class: 'st-btn', 'aria-expanded': 'false', 'aria-controls': how.id, text: "How it's built" });
  const replayBtn = h('button', { type: 'button', class: 'st-btn', text: 'Replay', hidden: true });
  const bar = h('div', { class: 'st-bar' }, [seg, h('span', { class: 'st-gap' }), replayBtn, tuneBtn, howBtn]);
  root.append(bar, status, how);
  host.append(root);

  const syncVariant = () => {
    if (!seg) return;
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.variant === state.variant)));
  };
  const refreshHow = () => { if (!how.hidden) renderHow(how, meta, mod, state.params); };

  /* tear down the running mount: its listeners (signal), its loops (destroy) and its DOM (its own layer) */
  const teardown = () => {
    if (controller) { controller.abort(); controller = null; }
    if (handle) { handle.destroy(); handle = null; }
    if (layer) { layer.remove(); layer = null; }
  };

  /* every mount gets its own layer and signal, so a mount that finishes after a newer one (or after the station
     left the screen) is destroyed instead of leaking */
  async function mountEffect() {
    teardown();
    const ctrl = new AbortController();
    const own = h('div', { class: 'st-layer' });
    controller = ctrl;
    layer = own;
    canvas.prepend(own);
    const ctx = { params: state.params, clock, reduced: state.reduced, phone: state.phone, need, base: BASE.href, motion, page, signal: ctrl.signal, content: null };
    try {
      const made = await mod.mount(own, ctx);
      if (ctrl.signal.aborted) { if (made) made.destroy(); own.remove(); return; }
      handle = made;
      replayBtn.hidden = !(handle && handle.replay);
      anatomy.refresh();
    } catch (err) {
      if (ctrl.signal.aborted) return;
      own.replaceChildren(h('p', { class: 'st-error', text: `This effect could not start: ${err.message}` }));
      console.error(`[motion room] ${id}`, err);
    }
  }

  const station = {
    id, meta, mod, root, clock, anatomy,
    get params() { return state.params; },
    get variant() { return state.variant; },
    get reduced() { return state.reduced; },
    get handle() { return handle; },
    get active() { return state.active; },
    async activate() {
      clock.paused = false;
      if (state.active) return;
      state.active = true;
      await mountEffect();
    },
    sleep() { clock.paused = true; },
    deactivate() {
      if (!state.active) return;
      state.active = false;
      teardown();
    },
    setParams(next, variant = null) {
      state.params = Object.freeze({ ...state.params, ...next });
      state.variant = variant ?? matchVariant(meta, state.params);
      syncVariant();
      if (handle && handle.update) handle.update(state.params);
      else if (state.active) mountEffect();
      anatomy.refresh();
      refreshHow();
      refreshTune(station);
    },
    pickVariant(name) { station.setParams(meta.variants[name], name); status.textContent = `${name} variant`; },
    reset() { station.setParams(defaultsOf(meta)); status.textContent = 'Back to the starting numbers'; },
    async setReduced(on) { state.reduced = on; if (state.active) await mountEffect(); refreshTune(station); },
    replay() { if (handle && handle.replay) handle.replay(); },
    interrupt() { if (handle && handle.interrupt) handle.interrupt(); },
    phonePreview() { openPhone(meta); },
    destroy() { station.deactivate(); closeTuneFor(station); anatomy.destroy(); root.remove(); },
  };

  syncVariant();
  tuneBtn.addEventListener('click', () => openTune(station, tuneBtn));
  replayBtn.addEventListener('click', () => station.replay());
  howBtn.addEventListener('click', () => {
    const open = how.hidden;
    how.hidden = !open;
    howBtn.setAttribute('aria-expanded', String(open));
    if (open) renderHow(how, meta, mod, state.params);
  });
  return station;
}
