/* fonts.html logic: one specimen per type set in RK_TYPE_SETS (looks.js), a shared tester (words, size,
 * light or dark ground) and a copy button that writes out the set for a project. */
(function () {
  'use strict';
  var SETS = window.RK_TYPE_SETS || {};
  var LOOKS = window.RK_LOOKS || [];
  var list = document.getElementById('ft-list');
  var input = document.getElementById('ft-text');
  var size = document.getElementById('ft-size');
  var sizeOut = document.getElementById('ft-size-out');
  var status = document.getElementById('ft-status');
  var DEFAULT_WORDS = 'Make the first page count.';

  /* how to use each set well (kept short; the long version is references/type-craft.md) */
  var TIPS = {
    signature: 'The studio’s own voice. Tight headings (-4%), generous text. Good when the work should feel like Rishi.',
    editorial: 'For long reads, case studies and notes. Serif headings with a calm sans for reading.',
    newsroom: 'Dense and sober. Use for updates, changelogs and anything that should feel reported.',
    luxe: 'High contrast hairlines: set headings at 64px and up only. Keep text light (Jost 300 to 400).',
    technical: 'One family on one grid. Dashboards, data and developer tools; numbers line up.',
    dev: 'Quirky and friendly. Product pages and builder tools; the mono labels rhyme with the headings.',
    warm: 'Soft, crafted serifs. Personal stories, food, travel, anything human and slow.',
    swiss: 'Precise and quiet. Portfolios and studios; one italic word may carry the accent.',
    poster: 'Loud condensed caps with a typewriter mono. Launches, events, posters, short lines only.'
  };
  var SAMPLE_READ = 'A good page says one thing clearly, then gets out of the way. This line shows how the reading face holds a paragraph at 17px.';

  function loadFonts(name) {
    var set = SETS[name];
    if (!set || document.querySelector('link[data-type-set="' + name + '"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = set.href;
    l.setAttribute('data-type-set', name);
    document.head.appendChild(l);
  }

  function looksUsing(name) {
    return LOOKS.filter(function (l) { return l.type === name && !l.studio; }).map(function (l) { return l.theme; });
  }

  function recipe(name) {
    var s = SETS[name];
    return [
      'Fonts: ' + s.label + ' (' + s.mood + ')',
      '  Headings  ' + s.display,
      '  Text      ' + s.text,
      '  Labels    ' + s.mono,
      '',
      'Use in a page',
      '  <html data-type="' + name + '">  with type-sets.css linked',
      '  <link rel="stylesheet" href="' + s.href + '">'
    ].join('\n');
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  Object.keys(SETS).forEach(function (name, i) {
    var s = SETS[name];
    loadFonts(name);
    var li = el('li', 'ft-set');
    li.setAttribute('data-type', name);
    li.setAttribute('aria-labelledby', 'ft-name-' + name);

    var show = el('div', 'ft-show');
    show.appendChild(el('p', 'ft-num', String(i + 1).padStart(2, '0') + ' · ' + s.display));
    var big = el('p', 'ft-big', DEFAULT_WORDS);
    big.setAttribute('data-say', '');
    show.appendChild(big);
    show.appendChild(el('p', 'ft-read', SAMPLE_READ));
    show.appendChild(el('p', 'ft-abc', 'Aa Bb Gg Rr 0123456789 &?!'));
    show.appendChild(el('p', 'ft-label', 'Label · ' + s.mono + ' · 12px'));
    li.appendChild(show);

    var info = el('div', 'ft-info');
    info.appendChild(el('h2', 'ft-name', s.label)).id = 'ft-name-' + name;
    info.appendChild(el('p', 'ft-mood', s.mood));
    var dl = el('dl', 'ft-spec');
    [['Headings', s.display], ['Text', s.text], ['Labels', s.mono]].forEach(function (row) {
      var d = el('div');
      d.appendChild(el('dt', '', row[0]));
      d.appendChild(el('dd', '', row[1]));
      dl.appendChild(d);
    });
    var used = looksUsing(name);
    if (used.length) {
      var d2 = el('div');
      d2.appendChild(el('dt', '', 'In the looks'));
      d2.appendChild(el('dd', '', used.join(', ')));
      dl.appendChild(d2);
    }
    info.appendChild(dl);
    info.appendChild(el('p', 'ft-tip', TIPS[name] || ''));
    var actions = el('div', 'ft-actions');
    var copyBtn = el('button', 'ln-btn is-sm', 'Copy this set');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', function () {
      var text = recipe(name);
      if (!navigator.clipboard) { status.textContent = 'Copy did not work here. Select the text and copy it.'; return; }
      navigator.clipboard.writeText(text).then(
        function () { status.textContent = s.label + ' set copied.'; },
        function () { status.textContent = 'Copy did not work here. Select the text and copy it.'; }
      );
    });
    var tryLink = el('a', 'ln-btn is-ghost is-sm', 'See it in a look');
    tryLink.href = 'looks.html';
    actions.appendChild(copyBtn);
    actions.appendChild(tryLink);
    info.appendChild(actions);
    li.appendChild(info);
    list.appendChild(li);
  });

  /* tester */
  function say() {
    var words = input.value.trim() || DEFAULT_WORDS;
    list.querySelectorAll('[data-say]').forEach(function (p) { p.textContent = words; });
  }
  input.addEventListener('input', say);
  function setSize() {
    var v = Math.round(Number(size.value)) || 72;
    sizeOut.textContent = String(v);
    list.style.setProperty('--ft-size', String(Math.min(v, Math.max(32, window.innerWidth / 7))));
  }
  size.addEventListener('input', setSize);
  window.addEventListener('resize', setSize);
  setSize();
  document.querySelectorAll('[data-ground]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-ground]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      list.classList.toggle('is-dark', b.getAttribute('data-ground') === 'dark');
    });
  });
})();
