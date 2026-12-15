/* fx/core.js: the motion library's engine. Loads vendor code on demand and mounts one effect into any element.
 *
 *   import { mountFx } from './fx/core.js';
 *   const fx = await mountFx(document.querySelector('#hero'), 'point-cloud', { colors: { bg: '#020921', accent: '#FF7A45' } });
 *   fx.replay(); fx.setSpeed(0.5); fx.setColors({ bg: '#F1EFE8', accent: '#D85A30' }); fx.destroy();
 *
 * opts: { colors, speed, reduced, mini, options } where options is passed to the effect as ctx.options (its own settings).
 * Every effect lives in fx/effects/<id>.js and exports  mount(stage, ctx) -> { replay, setSpeed, setColors, destroy, state? }.
 * Colours are never fixed by the library: the caller passes any background and accent, and the rest are derived. */

const BASE = new URL('../', import.meta.url);           /* the rishi folder */
const VENDOR = {
  gsap: 'vendor/gsap/gsap.min.js',
  ScrollTrigger: 'vendor/gsap/ScrollTrigger.min.js',
  SplitText: 'vendor/gsap/SplitText.min.js',
  Flip: 'vendor/gsap/Flip.min.js',
  MorphSVGPlugin: 'vendor/gsap/MorphSVGPlugin.min.js',
  DrawSVGPlugin: 'vendor/gsap/DrawSVGPlugin.min.js',
  CustomEase: 'vendor/gsap/CustomEase.min.js',
  Draggable: 'vendor/gsap/Draggable.min.js',
  InertiaPlugin: 'vendor/gsap/InertiaPlugin.min.js',
  Observer: 'vendor/gsap/Observer.min.js',
  MotionPathPlugin: 'vendor/gsap/MotionPathPlugin.min.js',
  ScrambleTextPlugin: 'vendor/gsap/ScrambleTextPlugin.min.js',
  TextPlugin: 'vendor/gsap/TextPlugin.min.js',
  Physics2DPlugin: 'vendor/gsap/Physics2DPlugin.min.js',
};
const loaded = new Map();

const loadScript = (src) => new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = src; s.async = false;
  s.onload = resolve;
  s.onerror = () => reject(new Error(`Could not load ${src}`));
  document.head.append(s);
});

/* need('gsap') -> window.gsap; need('ScrollTrigger') -> the plugin, already registered; need('three') -> the three.js module */
export function need(name) {
  if (loaded.has(name)) return loaded.get(name);
  let p;
  if (name === 'three') {
    p = import(new URL('vendor/three/three.module.js', BASE).href);
  } else if (name === 'gsap') {
    p = window.gsap ? Promise.resolve(window.gsap) : loadScript(new URL(VENDOR.gsap, BASE).href).then(() => window.gsap);
  } else if (VENDOR[name]) {
    p = need('gsap').then(() => (window[name] ? null : loadScript(new URL(VENDOR[name], BASE).href))).then(() => {
      const plugin = window[name];
      if (!plugin) throw new Error(`${name} did not load`);
      window.gsap.registerPlugin(plugin);
      return plugin;
    });
  } else {
    p = Promise.reject(new Error(`Unknown vendor: ${name}`));
  }
  loaded.set(name, p);
  return p;
}

/* ------------------------------------------------------------------ colour: any bg + accent in, a full set out */
const hexToRgb = (h) => { const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (r) => '#' + r.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const lum = (h) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = hexToRgb(h); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const mix = (a, b, t) => { const p = hexToRgb(a); const q = hexToRgb(b); return rgbToHex(p.map((v, i) => v + (q[i] - v) * t)); };

export function makeColors(input = {}) {
  const bg = input.bg || '#020921';
  const accent = input.accent || '#FF7A45';
  const dark = lum(bg) < 0.18;
  const ink = input.ink || (dark ? '#F6F6FF' : '#020921');
  return {
    bg, accent, ink,
    soft: input.soft || mix(bg, accent, dark ? 0.35 : 0.28),   /* a quiet tint of the accent on this ground */
    muted: input.muted || mix(bg, ink, 0.55),                   /* secondary text */
    line: input.line || mix(bg, ink, dark ? 0.16 : 0.12),       /* hairlines */
    onAccent: contrast(accent, '#FFFFFF') >= contrast(accent, '#0C0C0C') ? '#FFFFFF' : '#0C0C0C',
    dark,
  };
}

export function paint(el, c) {
  const map = { bg: '--fx-bg', ink: '--fx-ink', accent: '--fx-accent', soft: '--fx-soft', muted: '--fx-muted', line: '--fx-line', onAccent: '--fx-on-accent' };
  Object.entries(map).forEach(([k, v]) => el.style.setProperty(v, c[k]));
  el.dataset.fxTone = c.dark ? 'dark' : 'light';
}

/* ------------------------------------------------------------------ mount */
export async function mountFx(el, id, opts = {}) {
  const mod = await import(new URL(`fx/effects/${id}.js`, BASE).href);
  const colors = makeColors(opts.colors);
  const speed = opts.speed || 1;
  const reduced = opts.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.classList.add('fx-host');
  paint(el, colors);
  el.style.setProperty('--fx-speed', String(speed));
  const frames = { count: 0 };
  const ctx = { colors, speed, reduced, mini: !!opts.mini, options: opts.options || {}, need, base: BASE.href, frames, makeColors, mix, contrast };
  const handle = await mod.mount(el, ctx);
  return {
    id,
    frames,
    replay: () => handle.replay && handle.replay(),
    setSpeed: (s) => { el.style.setProperty('--fx-speed', String(s)); if (handle.setSpeed) handle.setSpeed(s); },
    setColors: (c) => { const next = makeColors(c); paint(el, next); if (handle.setColors) handle.setColors(next); },
    state: () => (handle.state ? handle.state() : {}),
    destroy: () => { if (handle.destroy) handle.destroy(); el.classList.remove('fx-host'); },
  };
}
