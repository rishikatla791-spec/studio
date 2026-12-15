/* The studio's shared menu: every room of the studio site, one button away, on every studio page.
 * Markup: <button class="ln-btn is-ghost is-sm" type="button" data-studio-rooms>Rooms</button> in the page bar,
 * then <script src="studio-nav.js" defer></script>. The script builds the panel, marks the room you are in, works
 * with keyboard (Esc closes, focus returns to the button) and becomes a full sheet on phones.
 * Add a room: add it to ROOMS below. Paths are relative to this file's folder. */
(function () {
  'use strict';

  var ROOMS = [
    { group: 'The building', items: [
      { href: 'index.html', name: 'Brand book', note: 'The idea, the mark and the system' }
    ] },
    { group: 'Collections', items: [
      { href: 'index.html#colour', name: 'Colours', note: '13 families, your nine exact' },
      { href: 'fonts.html', name: 'Fonts', note: 'Nine type sets, side by side' },
      { href: 'gallery.html', name: 'Images', note: 'The photo collection' },
      { href: 'motion-library.html', name: 'Motion library', note: 'Thirty effects to play with' },
      { href: 'components.html', name: 'Components', note: 'Every piece and every state' },
      { href: 'components.html#icons', name: 'Icons', note: 'The icon set' }
    ] },
    { group: 'Use them', items: [
      { href: 'looks.html', name: 'Looks', note: 'Colours, fonts and motion per project' },
      { href: 'templates/index.html', name: 'Templates', note: 'Pages, decks, print and email' }
    ] },
    { group: 'Guides', items: [
      { href: 'motion-gallery.html', name: 'Motion gallery', note: 'The signature moves in full' },
      { href: 'imagery.html', name: 'Imagery', note: 'Light, film and framing' },
      { href: 'voice.html', name: 'Voice', note: 'How the words sound' }
    ] }
  ];

  var script = document.currentScript;
  var base = script ? script.src.replace(/[^/]*$/, '') : '';

  var CSS = '' +
    '.sn-panel{position:fixed;z-index:80;top:72px;right:max(16px,calc((100vw - 1200px) / 2));width:min(560px,calc(100vw - 32px));' +
    'max-height:calc(100svh - 96px);overflow:auto;overscroll-behavior:contain;padding:20px;border-radius:24px;background:var(--surface,#fff);' +
    'color:var(--ink-body);box-shadow:var(--lift-3);display:grid;grid-template-columns:1fr 1fr;gap:18px 20px;' +
    'opacity:0;transform:translateY(-8px) scale(.98);transform-origin:top right;pointer-events:none;visibility:hidden;' +
    'transition:opacity .22s var(--ease-ui,ease),transform .32s var(--ease-out,ease),visibility 0s linear .32s}' +
    '.sn-panel.is-open{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition:opacity .22s var(--ease-ui,ease),transform .32s var(--ease-out,ease),visibility 0s}' +
    '.sn-group{display:grid;gap:6px;align-content:start}' +
    '.sn-group:first-child{grid-column:1/-1}' +
    '.sn-group:nth-child(2){grid-row:span 2}' +
    '.sn-cap{margin:0 0 2px;padding-inline:10px;font:500 11px/1.4 var(--font-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-faint)}' +
    '.sn-link{display:grid;gap:2px;padding:10px;border-radius:14px;color:var(--ink);text-decoration:none;min-height:44px;transition:background .18s}' +
    '.sn-link b{font:600 16px/1.25 var(--font-display);letter-spacing:-.01em}' +
    '.sn-link span{font-size:13px;line-height:1.4;color:var(--ink-soft)}' +
    '.sn-link:hover{background:var(--bg-2)}' +
    '.sn-link:focus-visible{outline:2px solid var(--focus);outline-offset:2px}' +
    '.sn-link[aria-current="page"]{background:var(--bg-2)}' +
    '.sn-link[aria-current="page"] b::after{content:"";display:inline-block;width:6px;height:6px;margin-left:8px;border-radius:50%;background:var(--spark);vertical-align:middle}' +
    '.sn-scrim{position:fixed;inset:0;z-index:79;background:rgb(var(--shade,2 9 33) / .18);opacity:0;pointer-events:none;transition:opacity .22s}' +
    '.sn-scrim.is-open{opacity:1;pointer-events:auto}' +
    '.bk-bar-end .sn-btn.ln-btn,.cp-bar-end .sn-btn.ln-btn{display:inline-flex}' +
    '.bk-bar-end,.cp-bar-end{margin-left:auto}' +
    '[data-studio-rooms] .sn-chev{transition:transform .25s var(--ease-out,ease)}' +
    '[data-studio-rooms][aria-expanded="true"] .sn-chev{transform:rotate(180deg)}' +
    '@media (max-width:640px){.sn-panel{top:auto;bottom:0;right:0;left:0;width:auto;max-height:82svh;border-radius:24px 24px 0 0;' +
    'grid-template-columns:1fr;padding:20px 16px calc(20px + env(safe-area-inset-bottom));transform:translateY(24px);transform-origin:bottom}}' +
    '@media (prefers-reduced-motion:reduce){.sn-panel,.sn-scrim,[data-studio-rooms] .sn-chev{transition:none}}' +
    '@media print{.sn-panel,.sn-scrim{display:none}}';

  function here(href) {
    var target = new URL(href, base);
    var now = new URL(location.href);
    if (target.pathname !== now.pathname) return false;
    return (target.hash || '') === (now.hash || '') || (!target.hash && !now.hash);
  }

  function build(btn) {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    var panel = document.createElement('nav');
    panel.className = 'sn-panel';
    panel.id = 'sn-panel';
    panel.setAttribute('aria-label', 'Studio rooms');
    ROOMS.forEach(function (g) {
      var group = document.createElement('div');
      group.className = 'sn-group';
      var cap = document.createElement('p');
      cap.className = 'sn-cap';
      cap.textContent = g.group;
      group.appendChild(cap);
      g.items.forEach(function (r) {
        var a = document.createElement('a');
        a.className = 'sn-link';
        a.href = base + r.href;
        if (here(r.href)) a.setAttribute('aria-current', 'page');
        var b = document.createElement('b');
        b.textContent = r.name;
        var s = document.createElement('span');
        s.textContent = r.note;
        a.appendChild(b);
        a.appendChild(s);
        group.appendChild(a);
      });
      panel.appendChild(group);
    });
    var scrim = document.createElement('div');
    scrim.className = 'sn-scrim';
    document.body.appendChild(scrim);
    document.body.appendChild(panel);

    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'sn-panel');
    if (!btn.querySelector('.sn-chev')) {
      btn.insertAdjacentHTML('beforeend', '<svg class="ln-i is-sm sn-chev" aria-hidden="true"><use href="' + base + 'icons.svg#i-chevron-down"/></svg>');
    }

    function open() {
      panel.classList.add('is-open');
      scrim.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      var first = panel.querySelector('[aria-current="page"]') || panel.querySelector('a');
      if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 30);
    }
    function close(back) {
      if (!panel.classList.contains('is-open')) return;
      panel.classList.remove('is-open');
      scrim.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      if (back) btn.focus();
    }
    btn.addEventListener('click', function () {
      if (panel.classList.contains('is-open')) close(true); else open();
    });
    scrim.addEventListener('click', function () { close(true); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close(true);
    });
    panel.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !panel.contains(e.relatedTarget) && e.relatedTarget !== btn) close(false);
    });
    panel.addEventListener('click', function (e) {
      if (e.target.closest('a')) close(false);
    });
  }

  function start() {
    var btn = document.querySelector('[data-studio-rooms]');
    if (btn) build(btn);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
