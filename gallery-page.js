/* gallery.html logic: photo cards from RK_PHOTOS, grounds from RK_PALETTE (any colour in the collection, or a
 * mix where every photo gets its own), group filter, and a keyboard-friendly viewer with downloads. */
(function () {
  'use strict';
  var PHOTOS = window.RK_PHOTOS || [];
  var PAL = window.RK_PALETTE || { dark: [], soft: [], accent: [] };
  var grid = document.getElementById('gl-grid');
  var rail = document.getElementById('gl-rail');
  var view = document.getElementById('gl-view');
  var vImg = document.getElementById('gl-v-img');
  var vStage = document.getElementById('gl-v-stage');
  var current = 0;
  var visible = [];

  /* grounds: his nine exact, the soft scale's light steps, the light steps of the accents, carbon paper */
  var GROUNDS = [];
  PAL.dark.forEach(function (c) { GROUNDS.push({ name: c.name, hex: c.hex }); });
  (PAL.soft[0] ? [['50', 'soft 50'], ['200', 'soft 200'], ['400', 'soft 400']] : []).forEach(function (s) {
    GROUNDS.push({ name: s[1], hex: PAL.soft[0].ramp[s[0]] });
  });
  PAL.accent.forEach(function (c) {
    GROUNDS.push({ name: c.name + ' 50', hex: c.ramp['50'] });
    GROUNDS.push({ name: c.name, hex: c.hex });
  });
  var carbon = PAL.dark.filter(function (c) { return c.name === 'carbon'; })[0];
  if (carbon) GROUNDS.push({ name: 'carbon 100', hex: carbon.ramp['100'] });
  /* the mix cycles through grounds that suit portraits, light and dark */
  var MIX_ORDER = ['soft 200', 'night', 'spark 50', 'plum', 'ice 50', 'ultra', 'rose 50', 'abyss', 'carbon 100', 'soft 400'];
  var MIX = MIX_ORDER.map(function (n) { return GROUNDS.filter(function (g) { return g.name === n; })[0]; }).filter(Boolean);

  function groundFor(i, choice) {
    if (choice !== 'mixed') return choice;
    return MIX.length ? MIX[i % MIX.length] : { name: 'soft 200', hex: '#DFDDFE' };
  }

  /* cards */
  var counts = { all: PHOTOS.length, women: 0, men: 0, outfit: 0 };
  PHOTOS.forEach(function (p, i) {
    counts[p.group] = (counts[p.group] || 0) + 1;
    var li = document.createElement('li');
    li.className = 'gl-card' + (p.w > p.h * 1.3 ? ' is-wide' : '');
    li.setAttribute('data-group', p.group);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gl-open';
    btn.setAttribute('aria-label', 'Open ' + p.name + ': ' + p.alt);
    var stage = document.createElement('div');
    stage.className = 'gl-stage';
    var img = document.createElement('img');
    img.src = 'photos/' + p.file + '.webp';
    img.alt = '';
    img.width = p.w;
    img.height = p.h;
    img.loading = i < 8 ? 'eager' : 'lazy';
    img.decoding = 'async';
    var tag = document.createElement('span');
    tag.className = 'gl-ground-name';
    tag.setAttribute('aria-hidden', 'true');
    stage.appendChild(img);
    stage.appendChild(tag);
    var cap = document.createElement('span');
    cap.className = 'gl-cap';
    cap.textContent = p.name;
    var num = document.createElement('span');
    num.textContent = String(i + 1).padStart(2, '0');
    cap.appendChild(num);
    btn.appendChild(stage);
    btn.appendChild(cap);
    btn.addEventListener('click', function () { openAt(i); });
    li.appendChild(btn);
    grid.appendChild(li);
  });
  Object.keys(counts).forEach(function (k) {
    var n = document.getElementById('gl-n-' + k);
    if (n) n.textContent = String(counts[k]);
  });

  /* grounds rail */
  var choice = 'mixed';
  function paint() {
    grid.querySelectorAll('.gl-card').forEach(function (li, i) {
      var g = groundFor(i, choice);
      var st = li.querySelector('.gl-stage');
      st.style.setProperty('--gl-ground', g.hex);
      st.querySelector('.gl-ground-name').textContent = g.name + ' ' + g.hex.toUpperCase();
    });
    if (view.open) vStage.style.setProperty('--gl-ground', groundFor(current, choice).hex);
  }
  function addSwatch(label, value, hex, mixed) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'gl-sw' + (mixed ? ' is-mixed' : '');
    if (hex) b.style.setProperty('--c', hex);
    b.setAttribute('aria-label', label);
    b.title = label;
    b.setAttribute('aria-pressed', String(value === choice));
    b.addEventListener('click', function () {
      choice = value;
      rail.querySelectorAll('.gl-sw').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      paint();
    });
    rail.appendChild(b);
  }
  addSwatch('Mixed grounds', 'mixed', null, true);
  GROUNDS.forEach(function (g) { addSwatch(g.name + ' ' + g.hex.toUpperCase(), g, g.hex, false); });
  paint();

  /* filter */
  document.querySelectorAll('.gl-filter button').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.gl-filter button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      var g = b.getAttribute('data-g');
      grid.querySelectorAll('.gl-card').forEach(function (li) { li.hidden = g !== 'all' && li.getAttribute('data-group') !== g; });
    });
  });

  /* viewer */
  function visibleIndexes() {
    var out = [];
    grid.querySelectorAll('.gl-card').forEach(function (li, i) { if (!li.hidden) out.push(i); });
    return out;
  }
  function show(i) {
    var p = PHOTOS[i];
    current = i;
    vImg.src = 'photos/' + p.file + '.webp';
    vImg.alt = p.alt;
    document.getElementById('gl-v-name').textContent = String(i + 1).padStart(2, '0') + ' · ' + p.name;
    document.getElementById('gl-v-alt').textContent = p.alt;
    document.getElementById('gl-v-png').href = 'photos/' + p.file + '.png';
    document.getElementById('gl-v-webp').href = 'photos/' + p.file + '.webp';
    vStage.style.setProperty('--gl-ground', groundFor(i, choice).hex);
  }
  function openAt(i) {
    visible = visibleIndexes();
    show(i);
    if (typeof view.showModal === 'function') view.showModal(); else view.setAttribute('open', '');
  }
  function step(d) {
    visible = visibleIndexes();
    var at = visible.indexOf(current);
    if (at === -1 || !visible.length) return;
    show(visible[(at + d + visible.length) % visible.length]);
  }
  document.getElementById('gl-v-prev').addEventListener('click', function () { step(-1); });
  document.getElementById('gl-v-next').addEventListener('click', function () { step(1); });
  document.getElementById('gl-v-close').addEventListener('click', function () { view.close(); });
  view.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  });
  view.addEventListener('click', function (e) { if (e.target === view) view.close(); });
  view.addEventListener('close', function () {
    var btns = grid.querySelectorAll('.gl-open');
    if (btns[current]) btns[current].focus();
  });
})();
