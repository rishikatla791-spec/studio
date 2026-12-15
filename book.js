/* The brand book (index.html): renders the drawn parts from the real data, so nothing is typed twice.
 * Needs palette.js (window.RK_PALETTE), brand.js (window.LN) and seven.js (window.SEVEN), all loaded before it. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  const NS = 'http://www.w3.org/2000/svg';
  const S = window.SEVEN, P = window.RK_PALETTE;
  if (!S || !P) return;
  const up = (h) => h.toUpperCase();

  /* ---------------------------------------------------------------- contrast */
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  /* ---------------------------------------------------------------- chips */
  const chip = (hex, { ours = false, name = '', extra = '' } = {}) =>
    `<button class="chip${ours ? ' is-ours' : ''}" type="button" data-copy="${up(hex)}"${name ? ` data-name="${name}"` : ''} aria-label="${name ? name + ', ' : ''}${up(hex)}${ours ? ', his exact colour' : ''}, copy"><i style="background:${hex}"></i>${extra}<code>${up(hex)}</code></button>`;
  const flat = (id, list, ours = []) => { const h = document.getElementById(id); if (h) h.innerHTML = list.map((x) => chip(x, { ours: ours.includes(x) })).join(''); };

  /* ---------------------------------------------------------------- cover sky with star names */
  const cover = $('#cover-sky');
  if (cover) {
    const svg = S.svg({ line: true, boost: 1, label: 'The Saptarishi' });
    svg.querySelector('path')?.removeAttribute('style');
    const names = { alkaid: [0, 24], mizar: [-4, -16], alioth: [0, -19], megrez: [0, -13], phecda: [0, 20], merak: [0, 21], dubhe: [-18, 3] };
    Object.entries(S.STARS).forEach(([n, s]) => {
      const t = document.createElementNS(NS, 'text');
      const [dx, dy] = names[n];
      t.setAttribute('x', s.x + dx); t.setAttribute('y', s.y + dy);
      t.setAttribute('class', 'bk-star-name'); t.setAttribute('text-anchor', n === 'dubhe' ? 'end' : 'middle');
      t.textContent = n;
      svg.appendChild(t);
    });
    cover.appendChild(svg);
  }

  /* ---------------------------------------------------------------- construction drawing */
  const con = $('#construct');
  if (con) {
    const [W, H] = S.VIEW, pad = 30;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `${-pad} ${-pad} ${W + pad * 2} ${H + pad * 2}`);
    svg.setAttribute('aria-hidden', 'true');
    let g = '';
    for (let x = 0; x <= W; x += 22) g += `<line class="grid-line" x1="${x}" y1="${-pad / 2}" x2="${x}" y2="${H + pad / 2}"/>`;
    for (let y = 0; y <= H; y += 22) g += `<line class="grid-line" x1="${-pad / 2}" y1="${y}" x2="${W + pad / 2}" y2="${y}"/>`;
    const d = S.STARS.dubhe, m = S.STARS.merak;
    // the pointer line: from Merak through Dubhe, onward to north
    const ux = (d.x - m.x), uy = (d.y - m.y), L = Math.hypot(ux, uy);
    g += `<line class="grid-axis" x1="${m.x}" y1="${m.y}" x2="${d.x + ux / L * 40}" y2="${d.y + uy / L * 40}"/>`;
    g += `<text class="lbl" x="${d.x + ux / L * 44 - 2}" y="${d.y + uy / L * 44 - 4}" text-anchor="middle">to north</text>`;
    Object.values(S.STARS).forEach((s) => { g += `<circle class="ring" cx="${s.x}" cy="${s.y}" r="${(s.r + 7).toFixed(2)}"/>`; });
    svg.innerHTML = g;
    const mark = S.svg({ line: true, boost: 1 });
    mark.querySelector('path')?.removeAttribute('style');
    [...mark.childNodes].forEach((n) => svg.appendChild(n));
    const lab = { alkaid: [20, -2, 'start'], mizar: [-20, -6, 'end'], alioth: [0, -30, 'middle'], megrez: [0, -28, 'middle'], phecda: [0, 25, 'middle'], merak: [0, 25, 'middle'], dubhe: [-21, -1, 'end'] };
    Object.entries(S.STARS).forEach(([n, s]) => {
      const [dx, dy, a] = lab[n];
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', s.x + dx); t.setAttribute('y', s.y + dy); t.setAttribute('text-anchor', a); t.setAttribute('class', 'lbl-strong');
      t.textContent = n;
      const t2 = document.createElementNS(NS, 'text');
      t2.setAttribute('x', s.x + dx); t2.setAttribute('y', s.y + dy + 9); t2.setAttribute('text-anchor', a); t2.setAttribute('class', 'lbl');
      t2.textContent = `mag ${s.mag.toFixed(2)}`;
      svg.append(t, t2);
    });
    svg.querySelectorAll('.sv-line').forEach((p) => { p.setAttribute('stroke', 'var(--sv-line)'); p.setAttribute('fill', 'none'); p.setAttribute('stroke-width', '1.4'); });
    svg.querySelectorAll('.sv-pearl').forEach((c) => c.setAttribute('fill', c.classList.contains('is-lit') ? 'var(--ember)' : 'var(--ink)'));
    con.appendChild(svg);
  }
  const RA = { alkaid: '13h 47m', mizar: '13h 24m', alioth: '12h 54m', megrez: '12h 15m', phecda: '11h 54m', merak: '11h 02m', dubhe: '11h 04m' };
  const DEC = { alkaid: '+49.3°', mizar: '+54.9°', alioth: '+56.0°', megrez: '+57.0°', phecda: '+53.7°', merak: '+56.4°', dubhe: '+61.8°' };
  const list = $('#starlist');
  if (list) list.innerHTML = S.ORDER.map((n) => `<li class="${n === S.LIT ? 'is-lit' : ''}"><strong style="text-transform:capitalize">${n}</strong>RA ${RA[n]}<br>Dec ${DEC[n]}<br>mag ${S.STARS[n].mag.toFixed(2)}</li>`).join('');

  /* ---------------------------------------------------------------- misuse: a second lit pearl */
  document.querySelectorAll('[data-misuse="twolit"]').forEach((h) => {
    const svg = S.svg({ line: true });
    svg.querySelectorAll('.sv-pearl')[1].classList.add('is-lit');
    h.appendChild(svg);
  });

  /* ---------------------------------------------------------------- colour */
  const dark = Object.fromEntries(P.dark.map((d) => [d.name, d]));
  const SOFT = { 50: '#F6F6FF', 100: '#EDECFF', 200: '#DFDDFE', 300: '#CECAFD', 400: '#BAB4FB', 500: '#A79DF8', 600: '#8F7FED', 700: '#7359DB', 800: '#5639B1', 900: '#361F77', 950: '#1B0E41' };

  const band = $('#skyband');
  if (band) {
    const sky = [['void', dark.void.hex], ['abyss', dark.abyss.hex], ['night', dark.night.hex], ['dusk', dark.dusk.hex], ['ink', dark.ink.hex], ['indigo', dark.indigo.hex], ['soft 950', SOFT[950]], ['ultra', dark.ultra.hex],
      ...[900, 800, 700, 600, 500, 400, 300, 200, 100, 50].map((k) => [`soft ${k}`, SOFT[k]])];
    band.style.setProperty('--n', sky.length);
    band.innerHTML = sky.map(([n, h]) => chip(h, { name: n, ours: Object.values(dark).some((d) => d.hex === h) })).join('');
  }

  const nine = $('#nine');
  if (nine) nine.innerHTML = P.dark.map((d) => chip(d.hex, { ours: true, name: d.name, extra: `<span>${d.name}</span>` })).join('');

  const soft = $('#softscale');
  if (soft) soft.innerHTML = Object.entries(SOFT).map(([k, h]) => chip(h, { name: `soft ${k}`, ours: k === '50', extra: `<small>${k}</small>` })).join('');

  flat('pal-nightcard', ['#040515', '#01011A', '#0E0F1E', '#1A1A31', '#3B3C48', '#F2F3FC', '#D7D9EC', '#B9BCD1', '#BAB4FB', '#020921'], ['#040515', '#01011A', '#020921']);
  flat('pal-plumcard', ['#26141D', '#442223', '#FBF1EC', '#D9C3C9', '#FF7A45'], ['#26141D']);

  const all = $('#pal-all');
  if (all) {
    const STEPS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
    [...P.dark, ...P.soft, ...P.accent].forEach((r) => {
      const nm = r.name === 'spark' ? 'ember' : r.name;
      all.append(el(`<p class="pal-name"><strong>${nm}</strong><span>${up(r.hex)}</span></p>`));
      all.append(el(`<div class="pal-row" role="group" aria-label="${r.name} family">${STEPS.map((k) => chip(r.ramp[k], { ours: k === r.pin, name: `${r.name === 'spark' ? 'ember' : r.name} ${k}` })).join('')}</div>`));
    });
  }

  /* ---------------------------------------------------------------- the colour pop (hover or focus any chip) */
  (() => {
    const pop = el('<div class="chip-pop" aria-hidden="true"><span class="pop-ours"></span><span class="pop-name"></span><code></code></div>');
    document.body.append(pop);
    const code = pop.querySelector('code'), nm = pop.querySelector('.pop-name'), W = 220, H = 168, GAP = 14;
    let current = null, hideTimer = 0;
    const sw = (c) => c.querySelector('i');
    const set = (x, y, sx, sy, small) => { pop.style.setProperty('--px', `${x}px`); pop.style.setProperty('--py', `${y}px`); pop.style.setProperty('--sx', sx); pop.style.setProperty('--sy', sy); pop.classList.toggle('is-small', small); };
    const toChip = (c) => { const r = sw(c).getBoundingClientRect(); set(r.left, r.top, r.width / W, r.height / H, true); pop.style.borderRadius = '60px'; };
    const target = (c) => {
      const r = sw(c).getBoundingClientRect();
      let x = r.left + r.width / 2 - W / 2, y = r.top - H - GAP;
      if (y < 76) y = r.bottom + GAP;
      x = Math.min(Math.max(12, x), innerWidth - W - 12);
      set(x, y, 1, 1, false); pop.style.borderRadius = '24px';
    };
    const show = (c) => {
      clearTimeout(hideTimer);
      const hex = c.dataset.copy;
      pop.style.backgroundColor = hex; code.textContent = hex; nm.textContent = c.dataset.name || '';
      pop.style.color = lum(hex) > 0.3 ? '#020921' : '#F6F6FF';
      pop.classList.toggle('is-ours', c.classList.contains('is-ours'));
      if (!current) { pop.classList.add('is-snap'); toChip(c); void pop.offsetWidth; pop.classList.remove('is-snap'); }
      current = c; pop.classList.add('is-on'); requestAnimationFrame(() => target(c));
    };
    const hide = () => { hideTimer = setTimeout(() => { if (!current) return; toChip(current); pop.classList.remove('is-on'); current = null; }, 90); };
    const chipOf = (e) => e.target.closest?.('.chip');
    document.addEventListener('pointerover', (e) => { const c = chipOf(e); if (c && e.pointerType !== 'touch') show(c); });
    document.addEventListener('pointerout', (e) => { const c = chipOf(e); if (c && !c.contains(e.relatedTarget)) hide(); });
    document.addEventListener('focusin', (e) => { const c = chipOf(e); if (c) show(c); });
    document.addEventListener('focusout', (e) => { if (chipOf(e)) hide(); });
    addEventListener('scroll', () => { if (current) { clearTimeout(hideTimer); toChip(current); pop.classList.remove('is-on'); current = null; } }, { passive: true });
  })();

  /* ---------------------------------------------------------------- system */
  const row = $('#countrow');
  if (row) {
    row.innerHTML = [1, 2, 3, 4, 5, 6].map((n) => `<figure><span class="sv-count" data-n="${n}" aria-label="${n} of 7"></span><figcaption class="bk-cap">${n}</figcaption></figure>`).join('');
    S.init(row);
  }
  const sp = $('#spacing');
  if (sp) sp.innerHTML = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128].map((v, i) => `<div><span>s-${i + 1} · ${v}</span><i style="--w:${Math.min(100, v / 1.28)}%"></i></div>`).join('');

  const ICONS = 'search menu close plus minus check arrow-right arrow-left arrow-up-right chevron-down chevron-right home user users settings bell mail send chat heart bookmark share link external download upload copy trash edit eye eye-off lock unlock calendar clock globe sun moon play pause image file folder filter grid list code terminal cart card phone pin info alert help logout refresh more bolt layers cursor wand rocket chart cube palette command'.split(' ');
  const icons = $('#icons');
  if (icons) icons.innerHTML = ICONS.map((n) => `<button type="button" data-copy='<svg class="ln-i" aria-hidden="true"><use href="icons.svg#i-${n}"/></svg>' aria-label="${n} icon, copy markup"><svg class="ln-i" aria-hidden="true"><use href="icons.svg#i-${n}"/></svg><span>${n}</span></button>`).join('');

  /* ---------------------------------------------------------------- motion and voice */
  const go = $('#spring-go');
  if (go) go.addEventListener('click', () => { ['#tr-calm', '#tr-pop'].forEach((id) => $(id).classList.toggle('is-go')); });
  const v = $('#verbs'), dn = $('#done');
  if (v && window.LN) window.LN.VERBS.slice(0, 9).forEach((w) => v.append(el(`<span class="ln-chip">${w}…</span>`)));
  if (dn && window.LN) window.LN.DONE.forEach((w) => dn.append(el(`<span class="ln-chip is-on"><svg class="ln-i is-sm" aria-hidden="true"><use href="icons.svg#i-check"/></svg>${w}</span>`)));

  /* ---------------------------------------------------------------- the bar: mark the chapter in view */
  const links = [...document.querySelectorAll('.bk-toc a')];
  const secs = links.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && secs.length) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === `#${e.target.id}`)));
    }), { rootMargin: '-45% 0px -50% 0px' });
    secs.forEach((s) => io.observe(s));
  }
})();
