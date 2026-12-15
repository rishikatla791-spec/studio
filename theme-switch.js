/* Studio theme switch (Seven Lights).
 * A project's look is data-palette="<name>" on <html> (names in themes.json / themes.js). This script:
 *  1. ?palette=<name>&type=<set> in the address previews any page in any theme and type set (not saved; projects
 *     pick theirs in the markup). Type sets need type-sets.css, and looks.js to load their fonts.
 *  2. keeps <meta name="theme-color"> equal to the theme's ground (--bg), also when data-palette changes later.
 *  3. on a page with <body data-theme-picker> and themes.js loaded, adds a small floating theme picker.
 * Load it in <head>, after themes.css (and themes.js when the picker is wanted). API: window.LnTheme.set(name),
 * LnTheme.get(), LnTheme.list(). */
(function () {
  'use strict';
  var root = document.documentElement;
  var NAME_OK = /^[a-z0-9][a-z0-9-]{0,40}$/;

  function known() {
    var t = window.RK_THEMES;
    return Array.isArray(t) ? t.map(function (x) { return x.name; }) : null;
  }
  function valid(name) {
    if (typeof name !== 'string' || !NAME_OK.test(name)) return false;
    var list = known();
    return !list || list.indexOf(name) !== -1;
  }

  function syncThemeColor() {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    var bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    if (bg) meta.setAttribute('content', bg);
    var inline = document.getElementById('ln-theme-bg');
    if (bg && inline) inline.textContent = 'html{background:' + bg + '}';
  }

  function set(name) {
    if (name === null || name === '') { root.removeAttribute('data-palette'); return true; }
    if (!valid(name)) return false;
    root.setAttribute('data-palette', name);
    return true;
  }

  function setType(name) {
    if (name === null || name === '') { root.removeAttribute('data-type'); return true; }
    if (typeof name !== 'string' || !NAME_OK.test(name)) return false;
    var sets = window.RK_TYPE_SETS;
    if (sets && !sets[name]) return false;
    root.setAttribute('data-type', name);
    if (sets && sets[name] && !document.querySelector('link[data-type-set="' + name + '"]')) {
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = sets[name].href;
      l.setAttribute('data-type-set', name);
      document.head.appendChild(l);
    }
    return true;
  }

  /* 1. preview from the address: ?palette=<theme>&type=<type set> */
  try {
    var params = new URLSearchParams(location.search);
    var q = params.get('palette');
    if (q) set(q.toLowerCase());
    var ty = params.get('type');
    if (ty) setType(ty.toLowerCase());
  } catch (e) { /* old browser: keep the page's own theme */ }
  /* a page that set data-type in its markup gets that set's fonts loaded too */
  if (root.getAttribute('data-type') && !document.querySelector('link[data-type-set]')) setType(root.getAttribute('data-type'));

  /* marks follow their ground: <img data-mark="lockup" src=".../mark/lockup.svg"> shows mark/<name>-night.svg on a
     dark ground (a dark theme or a dark panel) and mark/<name>.svg on a light one */
  function syncMarks() {
    var imgs = document.querySelectorAll('img[data-mark]');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      var name = img.getAttribute('data-mark');
      var cur = img.getAttribute('src') || '';
      var at = cur.lastIndexOf('mark/');
      if (!NAME_OK.test(name) || at === -1) continue;
      var dark = getComputedStyle(img.parentElement).colorScheme.indexOf('dark') !== -1;
      var next = cur.slice(0, at) + 'mark/' + name + (dark ? '-night' : '') + '.svg';
      if (next !== cur) img.setAttribute('src', next);
    }
  }

  /* 2. theme-color follows the ground */
  new MutationObserver(function () { requestAnimationFrame(function () { syncThemeColor(); syncMarks(); }); })
    .observe(root, { attributes: true, attributeFilter: ['data-palette', 'data-theme'] });

  /* 3. the floating picker */
  function picker() {
    var list = window.RK_THEMES;
    if (!document.body || !document.body.hasAttribute('data-theme-picker') || !Array.isArray(list)) return;
    var css = '.ln-tp{position:fixed;z-index:90;right:16px;bottom:16px;display:flex;align-items:center;gap:8px;' +
      'padding:6px 6px 6px 12px;border-radius:999px;background:var(--glass,rgb(255 255 255/.8));' +
      'border:1px solid var(--glass-line,rgb(0 0 0/.1));box-shadow:var(--lift-2,none);' +
      '-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font:500 12px/1 var(--font-mono,monospace);' +
      'color:var(--ink-soft,#555);letter-spacing:.06em;text-transform:uppercase}' +
      '.ln-tp select{font:500 14px/1.2 var(--font-text,system-ui);text-transform:none;letter-spacing:0;min-height:36px;' +
      'padding:6px 30px 6px 12px;border-radius:999px;border:1px solid var(--line-strong,#ccc);background:var(--surface,#fff);' +
      'color:var(--ink,#111)}.ln-tp select:focus-visible{outline:none;box-shadow:var(--ring)}' +
      '@media (max-width:430px){.ln-tp{left:12px;right:12px;bottom:12px;justify-content:space-between}}' +
      '@media print{.ln-tp{display:none}}';
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    var wrap = document.createElement('label');
    wrap.className = 'ln-tp';
    wrap.appendChild(document.createTextNode('Look'));
    var sel = document.createElement('select');
    sel.setAttribute('aria-label', 'Preview this page in a studio theme');
    var none = document.createElement('option');
    none.value = '';
    none.textContent = 'Page default';
    sel.appendChild(none);
    list.forEach(function (t) {
      var o = document.createElement('option');
      o.value = t.name;
      o.textContent = t.label || t.name;
      sel.appendChild(o);
    });
    sel.value = root.getAttribute('data-palette') || '';
    sel.addEventListener('change', function () {
      set(sel.value || null);
      try {
        var u = new URL(location.href);
        if (sel.value) u.searchParams.set('palette', sel.value); else u.searchParams.delete('palette');
        history.replaceState(null, '', u);
      } catch (e) { /* address stays as it is */ }
    });
    wrap.appendChild(sel);
    document.body.appendChild(wrap);
  }

  function ready() { syncThemeColor(); syncMarks(); picker(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();

  window.LnTheme = {
    set: set,
    setType: setType,
    get: function () { return root.getAttribute('data-palette'); },
    list: function () { return known() || []; }
  };
})();
