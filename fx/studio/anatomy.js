/* fx/studio/anatomy.js: "Anatomy" in the Tune panel. Outlines every moving part named in meta.anatomy (the effect
 * marks them with data-part="name"), labels each with its role and spring, and draws a storyboard: one bar per
 * part from its start, to 90% (where it looks done), to fully settled. Someone should be able to name every
 * moving part, its order and its timing from the overlay alone (motion-physics.md i2, requirement 1). */

import { ticker } from '../motion/index.js';

const make = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};

function storyboard(parts) {
  const timed = parts.filter((p) => Number.isFinite(p.to));
  if (!timed.length) return null;
  const end = Math.max(...timed.map((p) => p.to));
  const wrap = make('div', 'an-board');
  wrap.setAttribute('aria-label', 'Storyboard: when each part moves');
  timed.forEach((p) => {
    const row = make('div', 'an-row');
    const bar = make('div', 'an-bar');
    bar.style.setProperty('--a', `${(p.from / end) * 100}%`);
    bar.style.setProperty('--b', `${((p.to90 ?? p.to) / end) * 100}%`);
    bar.style.setProperty('--c', `${(p.to / end) * 100}%`);
    row.append(make('span', 'an-name', p.label.split(':')[0]), bar, make('span', 'an-ms', `${p.from} to ${p.to} ms`));
    wrap.append(row);
  });
  return wrap;
}

export function createAnatomy(canvas, meta, getParams = () => ({})) {
  let parts = [];
  let layer = null;
  let off = null;
  let on = false;

  /* labels that would cover each other climb above the one they hit */
  const unstack = (tags) => {
    const placed = [];
    tags.forEach((tag) => {
      tag.style.translate = '0 0';
      const r = tag.getBoundingClientRect();
      let lift = 0;
      for (let tries = 0; tries < 8; tries += 1) {
        const top = r.top - lift;
        const bottom = r.bottom - lift;
        const hit = placed.find((p) => r.left < p.right && r.right > p.left && top < p.bottom && bottom > p.top);
        if (!hit) break;
        lift += bottom - hit.top + 4;
      }
      tag.style.translate = `0 ${-lift}px`;
      placed.push({ left: r.left, right: r.right, top: r.top - lift, bottom: r.bottom - lift });
    });
  };

  const draw = () => {
    if (!layer) return;
    const host = canvas.getBoundingClientRect();
    const shown = [];
    layer.querySelectorAll('.an-box').forEach((box) => {
      const target = canvas.querySelector(`[data-part="${box.dataset.for}"]`);
      if (!target) { box.hidden = true; return; }
      const r = target.getBoundingClientRect();
      box.hidden = r.width === 0 && r.height === 0;
      box.style.transform = `translate(${r.left - host.left}px, ${r.top - host.top}px)`;
      box.style.width = `${r.width}px`;
      box.style.height = `${r.height}px`;
      if (!box.hidden) shown.push(box.firstElementChild);
    });
    unstack(shown);
  };

  const build = () => {
    parts = (typeof meta.anatomy === 'function' ? meta.anatomy(getParams()) : meta.anatomy) || [];
    layer = make('div', 'an-layer');
    layer.setAttribute('aria-hidden', 'true');
    parts.filter((p) => p.part).forEach((p, i) => {
      const box = make('div', 'an-box');
      box.dataset.for = p.part;
      const tag = make('span', 'an-tag', `${i + 1} ${p.label}`);
      box.append(tag);
      layer.append(box);
    });
    const board = storyboard(parts);
    if (board) layer.append(board);
    canvas.append(layer);
    off = ticker.add(draw);
  };

  const remove = () => {
    if (off) { off(); off = null; }
    if (layer) { layer.remove(); layer = null; }
  };

  return {
    get on() { return on; },
    toggle() { on = !on; if (on) build(); else remove(); },
    refresh() { if (on) { remove(); build(); } },
    destroy: remove,
  };
}
