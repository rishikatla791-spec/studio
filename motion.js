/* Seven Lights motion, version 2 (2026-12-08). Load with defer after seven.js. Pairs with motion.css.
 *   [data-reveal="words"]                  splits a heading into words for the word-by-word rise (keeps inner tags)
 *   [data-open="#id"] on a button          opens <dialog id class="sv-panel"> by growing the card's .sv-open-media
 *                                          into the panel's .sv-open-media (View Transitions); Esc, the close button
 *                                          or a click on the backdrop shrink it back; focus returns to the card
 *   .sv-gallery [data-seven-progress]      seven pearls that light as you travel through the gallery
 *   [data-chapter-count] + [data-chapter]  a counter (in a top bar) whose pearls light up to the chapter in view
 *   .sv-stick                              fits the held cover to the screen (sets top and --stick-from)
 * Reduced motion: words are not split, panels open without the grow, counters jump. */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const vt = typeof document.startViewTransition === 'function' && !reduce;

  /* ---------------------------------------------------------------- words */
  function splitWords(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((p) => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            const s = document.createElement('span');
            s.className = 'sv-w'; s.textContent = p; s.style.setProperty('--w', i++);
            frag.appendChild(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && !n.classList.contains('sv-w')) walk(n);
      });
    };
    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
    walk(el);
    $$('.sv-w', el).forEach((w) => w.setAttribute('aria-hidden', 'true'));
  }
  if (!reduce) $$('[data-reveal="words"]').forEach(splitWords);

  /* ---------------------------------------------------------------- open to full screen */
  const NAME = 'sv-open-media';
  let busy = false; // one grow or shrink at a time: a second one would skip the first and lose the shared element
  function swap(fromEl, toEl, change, done) {
    if (!vt || !fromEl || !toEl) { change(); done(); return; }
    busy = true;
    fromEl.style.viewTransitionName = NAME;
    const t = document.startViewTransition(() => {
      fromEl.style.viewTransitionName = '';
      toEl.style.viewTransitionName = NAME;
      change();
    });
    t.ready.catch(() => {}); // a skipped transition rejects ready; the change itself has still happened
    t.finished.catch(() => {}).finally(() => { toEl.style.viewTransitionName = ''; busy = false; done(); });
  }
  function openPanel(card) {
    const panel = document.querySelector(card.dataset.open);
    if (!panel || panel.open || busy) return;
    panel._card = card;
    swap(card.querySelector('.sv-open-media'), panel.querySelector('.sv-open-media'),
      () => panel.showModal(), () => panel.querySelector('.sv-panel-x')?.focus());
  }
  function closePanel(panel) {
    if (!panel.open || busy) return;
    const card = panel._card;
    swap(panel.querySelector('.sv-open-media'), card?.querySelector('.sv-open-media'),
      () => panel.close(), () => card?.focus());
  }
  $$('[data-open]').forEach((card) => card.addEventListener('click', () => openPanel(card)));
  $$('.sv-panel').forEach((panel) => {
    panel.querySelectorAll('.sv-panel-copy > *').forEach((c, i) => c.style.setProperty('--i', i));
    panel.addEventListener('cancel', (e) => { e.preventDefault(); closePanel(panel); }); // Esc shrinks it back
    panel.querySelector('.sv-panel-x')?.addEventListener('click', () => closePanel(panel));
    // no backdrop click: the panel fills the screen, and a click on its own scrollbar must not close it
  });

  /* ---------------------------------------------------------------- the gallery's pearls */
  const S = window.SEVEN;
  $$('[data-seven-progress]').forEach((host) => {
    if (!S || host.dataset.svDone) return;
    host.dataset.svDone = '1';
    host.appendChild(S.svg({ line: false, boost: 1.9, upto: 0, label: '' }));
    host.querySelector('svg').setAttribute('aria-hidden', 'true');
  });
  // When the row scrolls natively (phones, narrow windows, no scroll timelines, reduced motion) its own scroll drives
  // the bar and pearls. Pinned, the CSS timeline drives them. Checked on every update, so a resize or a turned tablet
  // switches cleanly between the two.
  $$('.sv-gallery').forEach((g) => {
    const track = g.querySelector('.sv-gal-track');
    if (!track) return;
    const bar = g.querySelector('.sv-gal-bar');
    const dots = $$('[data-seven-progress] circle', g);
    const update = () => {
      if (getComputedStyle(track).overflowX === 'visible') { // pinned: the timeline owns them
        bar?.style.removeProperty('--p'); dots.forEach((d) => d.style.removeProperty('opacity')); return;
      }
      const max = track.scrollWidth - track.clientWidth;
      const p = max > 0 ? track.scrollLeft / max : 1;
      bar?.style.setProperty('--p', p.toFixed(3));
      dots.forEach((d, i) => { d.style.opacity = p >= i / 7 ? '1' : '.2'; });
    };
    track.addEventListener('scroll', update, { passive: true });
    matchMedia('(min-width: 861px)').addEventListener('change', update);
    update();
  });

  /* ---------------------------------------------------------------- the chapter counter */
  const counter = document.querySelector('[data-chapter-count]');
  const chapters = $$('[data-chapter]');
  if (counter && S && chapters.length) {
    counter.appendChild(S.svg({ line: false, boost: 1.9, upto: 0, label: '' }));
    counter.querySelector('svg').setAttribute('aria-hidden', 'true');
    const dots = $$('circle', counter);
    const set = (n) => {
      dots.forEach((d, i) => { d.style.opacity = i < n ? '1' : '.2'; });
      counter.setAttribute('aria-label', n ? `Chapter ${n} of 7` : 'Cover');
    };
    set(0);
    // the cover can stay in view under the sheets (.sv-stick), so the deepest chapter in the middle band wins
    const inBand = new Set();
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { const n = parseInt(e.target.dataset.chapter, 10) || 0; if (e.isIntersecting) inBand.add(n); else inBand.delete(n); });
      set(inBand.size ? Math.max(...inBand) : 0);
    }, { rootMargin: '-45% 0px -50% 0px' });
    chapters.forEach((c) => io.observe(c));
  }

  /* ---------------------------------------------------------------- the cover that holds */
  // A cover taller than the screen scrolls to its end first, then holds while the next sheet slides over it.
  // Measured against 100svh (the small viewport), the same unit the CSS range uses, so a phone's address bar
  // collapsing mid-scroll changes nothing. Re-fitted when the cover or the page above it changes size.
  const sticks = $$('.sv-stick');
  if (sticks.length && !reduce) {
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const fitSticks = () => sticks.forEach((st) => {
      const want = parseFloat(getComputedStyle(st).getPropertyValue('--stick-top')) || 0;
      st.style.position = 'relative'; st.style.top = '0px';
      const docTop = st.getBoundingClientRect().top + scrollY;
      st.style.position = '';
      const top = Math.min(want, probe.offsetHeight - st.offsetHeight);
      st.style.top = `${top}px`;
      st.style.setProperty('--stick-from', `${Math.max(0, docTop - top)}px`);
    });
    let queued = 0;
    const refit = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; fitSticks(); }); };
    fitSticks();
    addEventListener('resize', refit, { passive: true });
    document.fonts?.ready.then(refit);
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(refit);
      sticks.forEach((st) => ro.observe(st));
      ro.observe(document.body);
    }
  }
})();
