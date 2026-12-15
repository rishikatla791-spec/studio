/* fx/studio/tune.js: the floating Tune panel. One panel for the page; it shows the station it was opened from.
 * Sliders for the numbers that define the feel, the three variants, time (speed, pause, one-frame step),
 * Replay and Interrupt, and views (anatomy, motion off, phone). The best studios ship the same kind of panel in
 * production (sites-craft.md: Immersive Garden, Unseen, 1MINUS1, Dogstudio; sites-3d.md: Active Theory). */

import { overshoot, settleTime, progressAt, resolve } from '../motion/index.js';

const SPEEDS = [1, 0.5, 0.25, 0.1];
let panel = null;
let current = null;
let opener = null;

const make = (tag, attrs = {}, kids = []) => {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === false || v === null || v === undefined) return;
    if (k === 'text') node.textContent = v; else node.setAttribute(k, v === true ? '' : v);
  });
  kids.filter(Boolean).forEach((kid) => node.append(kid));
  return node;
};
/* every control has a data-key, so focus survives a re-render */
const btn = (key, text, onClick, attrs = {}) => {
  const b = make('button', { type: 'button', class: 'tn-btn', 'data-key': key, text, ...attrs });
  b.addEventListener('click', onClick);
  return b;
};
const fmt = (v, p) => {
  const decimals = (String(p.step).split('.')[1] || '').length;
  return `${Number(v).toFixed(decimals)}${p.unit ? ` ${p.unit}` : ''}`;
};

function ensurePanel() {
  if (panel) return panel;
  panel = make('aside', { class: 'tn', id: 'st-tune', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'tn-title', hidden: true, 'data-palette': 'first-light', 'data-type': 'signature', 'data-native-scroll': true });
  document.body.append(panel);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) closeTune(); });
  return panel;
}

function svgEl(tag, attrs) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  return n;
}

function curveFigure(spec) {
  const sp = resolve(spec);
  const T = settleTime(sp);
  const W = 260;
  const H = 96;
  const top = Math.max(1 + overshoot(sp), 1.02);
  const y = (v) => H - 10 - (v / top) * (H - 24);
  const pts = Array.from({ length: 121 }, (_, i) => `${((i / 120) * W).toFixed(1)},${y(progressAt(sp, (i / 120) * T)).toFixed(1)}`);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tn-curve', 'aria-hidden': 'true' });
  svg.append(
    svgEl('line', { x1: 0, x2: W, y1: y(1), y2: y(1), class: 'tn-curve-target' }),
    svgEl('polyline', { points: pts.join(' '), class: 'tn-curve-line' }),
  );
  const facts = make('p', { class: 'tn-curve-facts', text: `Settles in ${Math.round(T * 1000)} ms · overshoot ${(overshoot(sp) * 100).toFixed(1)}%` });
  return make('figure', { class: 'tn-curve-fig' }, [svg, facts]);
}

function sliders(st) {
  return (st.meta.params || []).map((p) => {
    const id = `tn-${st.id}-${p.key}`;
    const out = make('output', { for: id, text: fmt(st.params[p.key], p) });
    const input = make('input', { type: 'range', id, 'data-key': `param:${p.key}`, min: p.min, max: p.max, step: p.step, value: st.params[p.key], 'aria-valuetext': fmt(st.params[p.key], p) });
    input.addEventListener('input', () => {
      const v = Number(input.value);
      out.textContent = fmt(v, p);
      input.setAttribute('aria-valuetext', fmt(v, p));
      st.setParams({ [p.key]: v }, null);
    });
    return make('div', { class: 'tn-field' }, [
      make('label', { for: id }, [make('span', { text: p.label }), out]),
      input,
      p.hint ? make('small', { text: p.hint }) : null,
    ]);
  });
}

function timeGroup(st) {
  const speeds = make('div', { class: 'tn-seg', role: 'group', 'aria-label': 'Speed' }, SPEEDS.map((s) =>
    btn(`speed:${s}`, `${s}×`, () => { st.clock.scale = s; render(); }, { 'aria-pressed': String(st.clock.scale === s) })));
  const pause = btn('pause', st.clock.paused ? 'Play' : 'Pause', () => { st.clock.paused = !st.clock.paused; render(); }, { 'aria-pressed': String(st.clock.paused) });
  const step = btn('step', 'Step one frame', () => st.clock.step(1 / 60), { disabled: !st.clock.paused });
  return make('div', { class: 'tn-group' }, [make('h3', { text: 'Time' }), speeds, make('div', { class: 'tn-row' }, [pause, step])]);
}

function actionRow(st) {
  const h = st.handle || {};
  return make('div', { class: 'tn-row' }, [
    h.replay ? btn('replay', 'Replay', () => st.replay()) : null,
    h.interrupt ? btn('interrupt', 'Interrupt mid-flight', () => st.interrupt()) : null,
    btn('reset', 'Reset', () => st.reset()),
    btn('copy', 'Copy these numbers', (e) => {
      const b = e.currentTarget;
      navigator.clipboard.writeText(JSON.stringify(st.params, null, 2)).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Copy failed'; });
    }),
  ]);
}

function viewGroup(st) {
  return make('div', { class: 'tn-group' }, [
    make('h3', { text: 'See it' }),
    make('div', { class: 'tn-row' }, [
      btn('anatomy', 'Anatomy', () => { st.anatomy.toggle(); render(); }, { 'aria-pressed': String(st.anatomy.on) }),
      btn('reduced', 'Motion off', async () => { await st.setReduced(!st.reduced); render(); }, { 'aria-pressed': String(st.reduced) }),
      btn('phone', 'Phone', () => st.phonePreview()),
    ]),
  ]);
}

function render() {
  if (!panel || !current) return;
  const st = current;
  const active = document.activeElement;
  const focusKey = active && panel.contains(active) ? active.dataset.key : null;
  const variants = Object.keys(st.meta.variants || {});
  const head = make('div', { class: 'tn-head' }, [
    make('div', {}, [make('p', { class: 'tn-kicker', text: 'Tune' }), make('h2', { id: 'tn-title', text: st.meta.title })]),
    btn('close', 'Close', () => closeTune(), { class: 'tn-btn tn-close', 'aria-label': 'Close the Tune panel' }),
  ]);
  const seg = variants.length ? make('div', { class: 'tn-seg', role: 'group', 'aria-label': 'Variant' },
    variants.map((n) => btn(`variant:${n}`, n[0].toUpperCase() + n.slice(1), () => st.pickVariant(n), { 'aria-pressed': String(st.variant === n) }))) : null;
  const body = make('div', { class: 'tn-body' }, [
    seg,
    st.meta.curve ? curveFigure(st.meta.curve(st.params)) : null,
    make('div', { class: 'tn-group' }, [make('h3', { text: 'The numbers' }), ...sliders(st)]),
    timeGroup(st), actionRow(st), viewGroup(st),
  ]);
  const scroll = panel.querySelector('.tn-body')?.scrollTop || 0;
  panel.replaceChildren(head, body);
  body.scrollTop = scroll;
  if (focusKey) panel.querySelector(`[data-key="${focusKey}"]`)?.focus({ preventScroll: true });
}

export function openTune(station, from) {
  ensurePanel();
  current = station;
  opener = from || null;
  render();
  panel.hidden = false;
  panel.querySelector('[data-key^="variant:"], [data-key^="param:"], button')?.focus({ preventScroll: true });
}

export function closeTune() {
  if (!panel) return;
  panel.hidden = true;
  current = null;
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
}

/* the station's numbers changed: while a slider is held, only redraw the curve and variant state */
export function refreshTune(station) {
  if (current !== station || !panel || panel.hidden) return;
  const active = document.activeElement;
  if (active && panel.contains(active) && active.type === 'range') {
    const fig = panel.querySelector('.tn-curve-fig');
    if (fig && station.meta.curve) fig.replaceWith(curveFigure(station.meta.curve(station.params)));
    panel.querySelectorAll('[data-key^="variant:"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === `variant:${station.variant}`)));
    return;
  }
  render();
}

export function closeTuneFor(station) { if (current === station) closeTune(); }
