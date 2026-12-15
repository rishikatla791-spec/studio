/* Seven Lights: draws Rishi's signature pieces from the real star geometry (mark/geometry.json, embedded here).
 * Load after brand.js:  <script src="seven.js" defer></script>
 *
 *   [data-seven-mark]                 the symbol (line + seven pearls, Dubhe lit). data-seven-mark="dots" drops the line
 *   [data-seven-loader] .sv-sky       the loader: pearls light one by one in sky order, ending on Dubhe
 *   .sv-count[data-n]                 chapter marker: the Dipper drawn up to star n (1 to 7); 7 lights Dubhe
 *   .sv-steps[data-step]              steps before data-step are done, data-step is current
 *
 * window.SEVEN = { STARS, ORDER, svg(opts) } so pages can draw their own constellations (e.g. the construction view).
 */
(() => {
  'use strict';

  // star positions in mark units (viewBox 264.33 x 157.83), radius by real brightness; order: handle to the pointer
  const STARS = {
    alkaid: { x: 16.55, y: 141.28, r: 10.55, mag: 1.86 },
    mizar: { x: 49.82, y: 85.16, r: 8.9, mag: 2.23 },
    alioth: { x: 91.94, y: 74.81, r: 11.0, mag: 1.77 },
    megrez: { x: 146.32, y: 64.08, r: 5.41, mag: 3.31 },
    phecda: { x: 176.75, y: 97.46, r: 8.08, mag: 2.44 },
    merak: { x: 249.99, y: 70.59, r: 8.34, mag: 2.37 },
    dubhe: { x: 247.33, y: 16.9, r: 10.9, mag: 1.79 },
  };
  const VIEW = [264.33, 157.83];
  const LINE = ['alkaid', 'mizar', 'alioth', 'megrez', 'dubhe', 'merak', 'phecda', 'megrez'];
  const ORDER = ['alkaid', 'mizar', 'alioth', 'megrez', 'phecda', 'merak', 'dubhe']; // the way the eye travels to north
  const LIT = 'dubhe';
  const NS = 'http://www.w3.org/2000/svg';
  const GAP = 7;

  const seg = (a, b, boost) => {
    const p = STARS[a], q = STARS[b];
    const d = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / d, uy = (q.y - p.y) / d;
    const g1 = p.r * boost + GAP, g2 = q.r * boost + GAP;
    return `M${(p.x + ux * g1).toFixed(2)} ${(p.y + uy * g1).toFixed(2)}L${(q.x - ux * g2).toFixed(2)} ${(q.y - uy * g2).toFixed(2)}`;
  };

  /* svg({ line: true, boost: 1, upto: 7 (count mode), loader: false, label }) -> SVGElement */
  function svg(opts = {}) {
    const { line = true, boost = 1, upto = null, loader = false, label = 'Rishi' } = opts;
    const pad = 12 * boost;
    const el = document.createElementNS(NS, 'svg');
    el.setAttribute('viewBox', `${-pad} ${-pad} ${VIEW[0] + pad * 2} ${VIEW[1] + pad * 2}`);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', label);
    if (line) {
      const path = document.createElementNS(NS, 'path');
      let d;
      if (upto == null) d = LINE.slice(1).map((b, i) => seg(LINE[i], b, boost)).join('');
      else d = ORDER.slice(1, upto).map((b, i) => seg(ORDER[i], b, boost)).join('');
      path.setAttribute('d', d);
      path.setAttribute('class', 'sv-line');
      if (upto == null) {
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke-width', String(1.6 * Math.max(1, boost * 0.9)));
        path.setAttribute('stroke-linecap', 'round');
        path.style.stroke = 'var(--sv-line)';
      }
      el.appendChild(path);
    }
    ORDER.forEach((name, i) => {
      const s = STARS[name];
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', s.x); c.setAttribute('cy', s.y); c.setAttribute('r', (s.r * boost).toFixed(2));
      c.style.setProperty('--i', i);
      const cls = ['sv-pearl'];
      if (upto != null && i < upto) cls.push('is-on');
      if (name === LIT && (upto == null || upto >= 7)) cls.push('is-lit');
      c.setAttribute('class', cls.join(' '));
      el.appendChild(c);
    });
    return el;
  }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function init(root = document) {
    root.querySelectorAll('[data-seven-mark]:not([data-sv-done])').forEach((host) => {
      host.dataset.svDone = '1';
      const dots = host.dataset.sevenMark === 'dots';
      host.appendChild(svg({ line: !dots, boost: dots ? 1.6 : 1, label: host.getAttribute('aria-label') || 'Rishi' }));
      if (!host.hasAttribute('role')) host.setAttribute('role', 'img');
      if (!host.hasAttribute('aria-label')) host.setAttribute('aria-label', 'Rishi');
    });

    root.querySelectorAll('[data-seven-loader] .sv-sky:not([data-sv-done]), .sv-sky[data-seven-loader]:not([data-sv-done])').forEach((sky) => {
      sky.dataset.svDone = '1';
      sky.appendChild(svg({ line: false, boost: 1.7, loader: true, label: '' }));
      sky.querySelector('svg').setAttribute('aria-hidden', 'true');
    });

    root.querySelectorAll('.sv-count[data-n]:not([data-sv-done])').forEach((host) => {
      host.dataset.svDone = '1';
      const n = Math.max(1, Math.min(7, parseInt(host.dataset.n, 10) || 1));
      host.appendChild(svg({ line: true, boost: 1.9, upto: n, label: host.getAttribute('aria-label') || `${n} of 7` }));
    });

    root.querySelectorAll('.sv-steps[data-step]').forEach((list) => {
      const step = parseInt(list.dataset.step, 10) || 1;
      [...list.children].forEach((li, i) => {
        li.classList.toggle('is-done', i + 1 < step);
        li.classList.toggle('is-current', i + 1 === step);
        if (i + 1 === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      });
    });

    // loaders pause off screen
    if (!reduce && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-paused', !e.isIntersecting)));
      root.querySelectorAll('.sv-sky').forEach((s) => io.observe(s));
    }
  }

  window.SEVEN = { STARS, ORDER, LINE, LIT, VIEW, svg, init };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => init());
  else init();
})();
