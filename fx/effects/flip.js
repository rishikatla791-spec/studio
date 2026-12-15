/* fx/effects/flip.js: team cards that flip in 3D (rotateY with perspective, back faces hidden) from a
 * black-and-white portrait to a short bio with links (reel 1, #15: "Saves space").
 * Flips on hover with a fine pointer, and on tap or Enter. Three across on a wide stage, one at a time
 * (swipe to the next) on a phone stage. People, names and bios are samples. */

const FLIP_IN = 720;          /* ms to turn to the back */
const FLIP_OUT = 520;         /* ms to turn back (exits are faster) */
const INTRO = 620;            /* ms each card takes to rise in */
const INTRO_GAP = 90;         /* ms between cards */
const HINT_AT = 1100;         /* ms after mount when the first card shows its back */
const HINT_HOLD = 1700;       /* ms it stays turned */

const PEOPLE = [
  { name: 'Mara Quinn', role: 'Design lead', photo: 'photos/03-bw-sunglasses.webp',
    bio: 'Leads product design. Ten years shaping calm, fast interfaces for small teams.' },
  { name: 'Theo Lind', role: 'Engineering', photo: 'photos/23-men-linen-shirt.webp',
    bio: 'Builds the front end and the motion system. Happiest when a page loads in under a second.' },
  { name: 'Ines Duarte', role: 'Brand and words', photo: 'photos/15-cream-suit-seated.webp',
    bio: 'Writes the words and keeps the brand honest. Former magazine editor, still edits everything twice.' },
];
const LINKS = ['Work', 'Profile', 'Email'];

const css = `
.fxfl-wrap { position: absolute; inset: 0; display: grid; place-items: center; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
.fxfl-track { display: flex; gap: 2.4cqw; padding: 4cqmin; }
.fxfl-card { flex: none; width: min(28cqw, 64cqh); aspect-ratio: 3 / 4; perspective: 1400px; container-type: inline-size; }
.fxfl-inner { position: relative; width: 100%; height: 100%; transform-style: preserve-3d;
  transition: transform calc(${FLIP_OUT}ms / var(--fx-speed, 1)) cubic-bezier(.3, 1.25, .5, 1); }
.fxfl-card.is-flipped .fxfl-inner { transform: rotateY(180deg); transition-duration: calc(${FLIP_IN}ms / var(--fx-speed, 1)); }
.fxfl-face { position: absolute; inset: 0; border-radius: 6cqi; overflow: hidden; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.fxfl-front { display: grid; grid-template-rows: minmax(0, 1fr) auto; background: var(--fl-card); border: 1px solid var(--fx-line); color: var(--fx-ink); }
.fxfl-photo { position: relative; margin: 4cqi 4cqi 0; border-radius: 3.5cqi; overflow: hidden; background: radial-gradient(120% 90% at 50% 20%, var(--fl-photo-hi), var(--fl-photo-lo)); }
.fxfl-photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 8%; filter: grayscale(1) contrast(1.08); transform: scale(1.35); transform-origin: 50% 10%; }
.fxfl-cap { padding: 4cqi 5cqi 5cqi; display: grid; gap: 1cqi; }
.fxfl-name { font: 600 max(10px, 7.4cqi)/1.1 'Bricolage Grotesque', system-ui, sans-serif; letter-spacing: -.01em; }
.fxfl-role { font: 500 max(8px, 4.4cqi)/1.2 'Geist Mono', ui-monospace, monospace; text-transform: uppercase; letter-spacing: .06em; color: var(--fx-muted); }
.fxfl-turn { all: unset; position: absolute; inset: 0; cursor: pointer; border-radius: 6cqi; }
.fxfl-turn:focus-visible { outline: 2px solid var(--fx-accent); outline-offset: -4px; }
.fxfl-back { transform: rotateY(180deg); background: var(--fx-accent); color: var(--fx-on-accent); padding: 4cqi 7cqi 7cqi; display: grid; grid-template-rows: auto auto auto 1fr; gap: 3cqi; }
.fxfl-head { display: flex; align-items: center; justify-content: space-between; gap: 2cqi; min-height: 44px; }
.fxfl-back .fxfl-role { color: inherit; opacity: .75; }
.fxfl-bio { margin: 0; font-size: max(10px, 6cqi); line-height: 1.4; }
.fxfl-links { display: flex; flex-wrap: wrap; gap: 2cqi; align-self: end; }
.fxfl-links a { color: inherit; font: 600 max(9px, 5cqi)/1 'Plus Jakarta Sans', system-ui, sans-serif; text-decoration: none; display: inline-flex; align-items: center;
  min-height: 44px; padding: 0 4cqi; border-radius: 999px; border: 1px solid currentColor; }
.fxfl-links a:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
.fxfl-links a:focus-visible, .fxfl-unturn:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.fxfl-unturn { all: unset; flex: none; margin-right: -3cqi; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; cursor: pointer; }
.fxfl-unturn svg { width: 20px; height: 20px; }
.fxfl-sample { font-size: max(8px, 4cqi); opacity: .7; }
@container (max-aspect-ratio: 1/1) {
  .fxfl-wrap { place-items: stretch; }
  .fxfl-track { overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; padding: 0 12cqw; gap: 4cqw; align-items: center; overscroll-behavior-x: contain; }
  .fxfl-track::-webkit-scrollbar { display: none; }
  .fxfl-card { width: min(76cqw, 64cqh); scroll-snap-align: center; }
}
.fx-reduced-fl .fxfl-inner { transition: none; }
.fx-mini .fxfl-track { gap: 3cqw; }
`;

function paintVars(el, c, mix) {
  el.style.setProperty('--fl-card', c.dark ? mix(c.bg, '#FFFFFF', 0.06) : mix(c.bg, '#FFFFFF', 0.7));
  el.style.setProperty('--fl-photo-hi', c.dark ? mix(c.bg, '#FFFFFF', 0.3) : mix(c.bg, '#FFFFFF', 0.85));
  el.style.setProperty('--fl-photo-lo', c.dark ? mix(c.bg, '#FFFFFF', 0.12) : mix(c.bg, c.ink, 0.16));
}

const BACK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';

function cardHTML(p, i, base, mini) {
  const src = new URL(p.photo, base).href;
  const turn = mini ? '' : `<button type="button" class="fxfl-turn" aria-label="${p.name}, ${p.role}. Show bio"></button>`;
  const back = mini
    ? `<div class="fxfl-face fxfl-back" aria-hidden="true"><span class="fxfl-role">${p.role}</span><p class="fxfl-bio">${p.bio}</p></div>`
    : `<div class="fxfl-face fxfl-back" inert>
        <div class="fxfl-head"><span class="fxfl-role">${p.role}</span>
          <button type="button" class="fxfl-unturn" aria-label="Back to ${p.name}'s photo">${BACK_ICON}</button></div>
        <p class="fxfl-bio">${p.bio}</p><span class="fxfl-sample">(sample)</span>
        <div class="fxfl-links">${LINKS.map((l) => `<a href="#" data-link>${l}</a>`).join('')}</div>
      </div>`;
  return `<div class="fxfl-card" data-i="${i}"><div class="fxfl-inner">
      <div class="fxfl-face fxfl-front">
        <div class="fxfl-photo"><img src="${src}" alt="" decoding="async" draggable="false"></div>
        <div class="fxfl-cap"><span class="fxfl-name">${p.name}</span><span class="fxfl-role">${p.role}</span></div>${turn}
      </div>${back}
    </div></div>`;
}

function build(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxfl-wrap';
  wrap.innerHTML = `<div class="fxfl-track" ${ctx.mini ? 'aria-hidden="true"' : 'role="list" aria-label="Team (sample)"'}>${PEOPLE.map((p, i) => cardHTML(p, i, ctx.base, ctx.mini)).join('')}</div>`;
  if (ctx.mini) stage.classList.add('fx-mini');
  if (ctx.reduced) stage.classList.add('fx-reduced-fl');
  stage.append(style, wrap);
  const cards = [...wrap.querySelectorAll('.fxfl-card')];
  if (!ctx.mini) cards.forEach((c) => c.setAttribute('role', 'listitem'));
  return { style, wrap, track: wrap.querySelector('.fxfl-track'), cards };
}

export function mount(stage, ctx) {
  const ui = build(stage, ctx);
  paintVars(ui.wrap, ctx.colors, ctx.mix);
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const flipped = PEOPLE.map(() => false);
  let speed = ctx.speed; let intros = []; let timers = []; let flips = 0;

  const flip = (i, on, focus) => {
    if (flipped[i] === on) return;
    flipped[i] = on; flips++;
    const card = ui.cards[i];
    card.classList.toggle('is-flipped', on);
    const front = card.querySelector('.fxfl-front'); const back = card.querySelector('.fxfl-back');
    if (!ctx.mini) { front.inert = on; back.inert = !on; }
    if (focus) (on ? back.querySelector('.fxfl-unturn') : front.querySelector('.fxfl-turn')).focus({ preventScroll: true });
  };

  const onClick = (e) => {
    if (e.target.closest('[data-link]')) { e.preventDefault(); return; }
    const card = e.target.closest('.fxfl-card'); if (!card) return;
    const i = Number(card.dataset.i);
    const kb = e.detail === 0;                     /* a keyboard press, not a pointer click */
    if (e.target.closest('.fxfl-turn')) flip(i, true, kb);
    else if (e.target.closest('.fxfl-unturn') || e.target.closest('.fxfl-back')) flip(i, false, kb);
  };
  const isHoverPointer = (e) => e.pointerType === 'mouse' && fine.matches;
  const onOver = (e) => { const c = e.target.closest('.fxfl-card'); if (c && isHoverPointer(e) && !c.contains(e.relatedTarget)) flip(Number(c.dataset.i), true); };
  const onOut = (e) => { const c = e.target.closest('.fxfl-card'); if (c && isHoverPointer(e) && !c.contains(e.relatedTarget)) flip(Number(c.dataset.i), false); };
  if (!ctx.mini) {
    ui.track.addEventListener('click', onClick);
    ui.track.addEventListener('pointerover', onOver);
    ui.track.addEventListener('pointerout', onOut);
  }

  const clear = () => { timers.forEach(clearTimeout); timers = []; intros.forEach((a) => a.cancel()); intros = []; };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms / speed));

  const play = () => {
    clear();
    PEOPLE.forEach((_, i) => flip(i, false));
    if (ctx.reduced) return;
    intros = ui.cards.map((c, i) => {
      const a = c.animate([{ opacity: 0, transform: 'translateY(28px) scale(.96)' }, { opacity: 1, transform: 'none' }],
        { duration: INTRO, delay: i * INTRO_GAP, easing: 'cubic-bezier(.2, .9, .25, 1.05)', fill: 'backwards' });
      a.playbackRate = speed;
      a.finished.then(() => { intros = intros.filter((x) => x !== a); }).catch(() => {});
      return a;
    });
    later(() => flip(0, true), HINT_AT);
    later(() => flip(0, false), HINT_AT + HINT_HOLD);
  };

  play();

  return {
    replay: play,
    setSpeed: (s) => { speed = s; intros.forEach((a) => { a.playbackRate = s; }); },
    setColors: (c) => paintVars(ui.wrap, c, ctx.mix),
    state: () => {
      const r = ui.track.getBoundingClientRect();
      const visible = ui.cards.filter((c) => { const b = c.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; }).length;
      return { flipped: [...flipped], flips, cards: ui.cards.length, visible, running: intros.length > 0 };
    },
    destroy: () => {
      clear();
      ui.track.removeEventListener('click', onClick);
      ui.track.removeEventListener('pointerover', onOver);
      ui.track.removeEventListener('pointerout', onOut);
      ui.wrap.remove(); ui.style.remove(); stage.classList.remove('fx-mini', 'fx-reduced-fl');
    },
  };
}
