/* fx/effects/motion-trail.js: a record shop page; Play sends the record (its label is the album art) into the mini player, with a
 * trail of fading copies behind it that reads as speed (reel 1, #14: "Makes it feel fast").
 * Technique: GSAP Flip reparents the record from the sleeve into the mini player and animates the difference. Six ghost clones are
 * laid on the start box and tweened to the same end box, each a few frames late and fainter, then removed. Clicking the mini
 * player runs the same move back. The vinyl itself turns slowly with a CSS loop. */

const GHOSTS = 6;
const GHOST_LAG = 0.045;          /* s between ghosts */
const GHOST_ALPHA = 0.42;         /* first ghost's opacity; each next one is fainter */
const FLY = 0.85;                 /* s at 1x */
const SPIN_TURN = -220;           /* deg the record turns while flying */
const MINI_EVERY = 2.2;           /* s between auto plays on a card */

const css = `
.fxmt-root { position: absolute; inset: 0; display: grid; grid-template-rows: auto 1fr auto; font-family: var(--font-text, 'Plus Jakarta Sans', system-ui, sans-serif); }
.fxmt-nav { display: flex; align-items: center; gap: 2.2cqw; padding: 2.6cqh 4cqw; font-size: clamp(10px, 1.15cqw, 13px); }
.fxmt-logo { font: 650 clamp(13px, 1.7cqw, 20px)/1 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.02em; margin-right: 1cqw; }
.fxmt-nav span:not(.fxmt-logo) { color: var(--fx-muted); }
.fxmt-main { display: grid; grid-template-columns: 1.05fr 1fr; gap: 4cqw; padding: 0 4cqw; min-height: 0; align-items: center; }
.fxmt-art { position: relative; height: min(100%, 44cqw); aspect-ratio: 1.5; max-width: 100%; }
.fxmt-sleeve { position: absolute; left: 0; top: 0; height: 100%; aspect-ratio: 1; z-index: 2; border-radius: 3px; overflow: hidden; box-shadow: 0 1.6cqh 3cqh rgb(0 0 0 / .3); }
.fxmt-sleeve svg, .fxmt-vinyl svg { width: 100%; height: 100%; display: block; }
.fxmt-dock { position: absolute; left: 33%; top: 4%; height: 92%; aspect-ratio: 1; z-index: 1; }
.fxmt-disc { width: 100%; height: 100%; border-radius: 50%; }
.fxmt-vinyl { width: 100%; height: 100%; border-radius: 50%; animation: fxmt-spin calc(7s / var(--fx-speed, 1)) linear infinite; box-shadow: 0 1cqh 2.4cqh rgb(0 0 0 / .35); }
.fxmt-paused .fxmt-vinyl, .fxmt-still .fxmt-vinyl { animation-play-state: paused; }
.fxmt-still .fxmt-vinyl { animation: none; }
@keyframes fxmt-spin { to { transform: rotate(360deg); } }
.fxmt-info { display: grid; gap: 1.4cqh; align-content: center; min-width: 0; }
.fxmt-artist { font: 500 clamp(9px, 1.05cqw, 12px)/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .08em; text-transform: uppercase; color: var(--fx-muted); }
.fxmt-title { margin: 0; font: 650 clamp(20px, 4.6cqw, 60px)/.95 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.04em; }
.fxmt-tracks { margin: 0; padding: 0; list-style: none; display: grid; gap: .5cqh; font-size: clamp(10px, 1.15cqw, 14px); }
.fxmt-tracks li { display: flex; justify-content: space-between; gap: 2cqw; padding-bottom: .5cqh; border-bottom: 1px solid var(--fx-line); }
.fxmt-tracks li span:last-child { color: var(--fx-muted); font-family: var(--font-mono, monospace); }
.fxmt-play { justify-self: start; min-height: 44px; display: inline-flex; align-items: center; gap: 10px; padding: 0 22px 0 18px; border: 0; border-radius: 99px;
  background: var(--fx-accent); color: var(--fx-on-accent); font: 600 clamp(13px, 1.3cqw, 16px)/1 var(--font-text, system-ui, sans-serif); cursor: pointer; transition: transform .15s; }
.fxmt-play:hover { transform: scale(1.03); }
.fxmt-play svg, .fxmt-mini svg.fxmt-icon { width: 16px; height: 16px; }
.fxmt-bar { padding: 1.6cqh 3cqw 2cqh; }
.fxmt-mini { width: 100%; min-height: 56px; display: flex; align-items: center; gap: 14px; padding: 6px 18px 6px 6px; border: 0; border-radius: 99px;
  background: color-mix(in srgb, var(--fx-ink) 8%, var(--fx-bg)); box-shadow: inset 0 0 0 1px var(--fx-line); color: var(--fx-ink); font: inherit; text-align: left; cursor: pointer; }
.fxmt-slot { width: 48px; height: 48px; flex: none; border-radius: 50%; background: color-mix(in srgb, var(--fx-ink) 14%, var(--fx-bg)); }
.fxmt-now { display: grid; gap: 3px; min-width: 0; font-size: clamp(11px, 1.15cqw, 14px); }
.fxmt-now b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .fxmt-now span { color: var(--fx-muted); font-size: .88em; }
.fxmt-mini .fxmt-icon { margin-left: auto; flex: none; }
.fxmt-trail { position: absolute; inset: 0; pointer-events: none; z-index: 3; }
.fxmt-ghost { position: absolute; left: 0; top: 0; border-radius: 50%; transform-origin: 0 0; will-change: transform, opacity; }
@container (max-aspect-ratio: 1/1) {
  .fxmt-main { grid-template-columns: 1fr; grid-template-rows: auto auto; gap: 2.4cqh; align-content: center; }
  .fxmt-art { height: auto; width: min(100%, 42cqh * 1.5); } .fxmt-tracks, .fxmt-nav span:not(.fxmt-logo) { display: none; }
  .fxmt-title { font-size: clamp(20px, 9cqw, 44px); }
}
@container (max-height: 300px) { .fxmt-tracks { display: none; } }
@container (max-aspect-ratio: 1/1) and (max-height: 360px) { .fxmt-artist { display: none; } .fxmt-art { width: min(100%, 34cqh * 1.5); } .fxmt-main { gap: 1.4cqh; } }
.fx-mini .fxmt-nav, .fx-mini .fxmt-tracks, .fx-mini .fxmt-artist { display: none; } .fx-mini .fxmt-main { padding-top: 3cqh; }
`;

const ICON_PLAY = '<svg class="fxmt-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const ICON_PAUSE = '<svg class="fxmt-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';

/* the sleeve: a drawn low sun over water, in palette tones */
const sleeveSvg = (uid) => `<svg viewBox="0 0 100 100" aria-hidden="true">
  <rect width="100" height="100" style="fill: color-mix(in srgb, var(--fx-accent) 14%, #0D0F1A)"/>
  <defs><radialGradient id="fxmt-glow${uid}"><stop offset="0" style="stop-color: var(--fx-accent); stop-opacity: .55"/><stop offset="1" style="stop-color: var(--fx-accent); stop-opacity: 0"/></radialGradient></defs>
  <circle cx="50" cy="46" r="34" fill="url(#fxmt-glow${uid})"/><circle cx="50" cy="46" r="13" style="fill: var(--fx-accent)"/>
  <rect y="60" width="100" height="40" style="fill: color-mix(in srgb, var(--fx-accent) 10%, #070812)"/>
  ${[64, 69, 75, 82, 90].map((y, i) => `<rect x="${38 - i * 3}" y="${y}" width="${24 + i * 6}" height="1.2" style="fill: var(--fx-accent)" opacity="${0.7 - i * 0.12}"/>`).join('')}
  <text x="7" y="11" style="font: 600 5px var(--font-mono, monospace); letter-spacing: .6px" fill="#fff">THE LANTERNS</text>
  <text x="7" y="17" style="font: 500 4px var(--font-mono, monospace); letter-spacing: .5px" fill="#fff" opacity=".6">PAPER MOONS</text></svg>`;

/* the record: grooves and a label carrying the same art */
const vinylSvg = () => `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#0C0C0E"/>
  ${[46, 42, 38, 34, 30, 26].map((r) => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width=".6"/>`).join('')}
  <path d="M50 4 A46 46 0 0 1 92 32" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="50" cy="50" r="17" style="fill: var(--fx-accent)"/><circle cx="50" cy="45" r="5.5" fill="#fff" fill-opacity=".85"/>
  <rect x="38" y="53" width="24" height="1" fill="#000" fill-opacity=".35"/><rect x="41" y="56" width="18" height="1" fill="#000" fill-opacity=".25"/>
  <circle cx="50" cy="50" r="1.6" fill="#0C0C0E"/></svg>`;

let uidSeq = 0;
function buildDom(stage, ctx) {
  const uid = ++uidSeq;
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxmt-root';
  const tracks = [['A1 Slow Water', '3:12'], ['A2 Pilot Light', '4:01'], ['B1 Ferry Home', '3:47'], ['B2 Lamplighter', '5:06']];
  root.innerHTML = `<nav class="fxmt-nav"><span class="fxmt-logo">Spindle</span><span>New in</span><span>Used</span><span>Pre-order</span></nav>
    <div class="fxmt-main"><div class="fxmt-art"><div class="fxmt-sleeve">${sleeveSvg(uid)}</div>
      <div class="fxmt-dock"><div class="fxmt-disc"><div class="fxmt-vinyl">${vinylSvg()}</div></div></div></div>
      <div class="fxmt-info"><span class="fxmt-artist">The Lanterns (sample)</span><h3 class="fxmt-title">Paper Moons</h3>
        <ul class="fxmt-tracks">${tracks.map(([t, d]) => `<li><span>${t}</span><span>${d}</span></li>`).join('')}</ul>
        <button type="button" class="fxmt-play" aria-pressed="false">${ICON_PLAY}<span>Play</span></button></div></div>
    <div class="fxmt-bar"><button type="button" class="fxmt-mini" aria-label="Mini player, nothing playing"><span class="fxmt-slot"></span>
      <span class="fxmt-now"><b>Nothing playing</b><span>Press Play on a record</span></span>${ICON_PLAY}</button></div>
    <div class="fxmt-trail"></div>`;
  stage.append(style, root);
  const q = (s) => root.querySelector(s);
  return { style, root, q, disc: q('.fxmt-disc'), dock: q('.fxmt-dock'), slot: q('.fxmt-slot'), play: q('.fxmt-play'), mini: q('.fxmt-mini'), trail: q('.fxmt-trail') };
}

/* ghosts: clones on the start box that chase the record to the end box, fainter and later each */
function launchGhosts(gsap, el, from, to, speed) {
  const s = el.root.getBoundingClientRect();
  const ghosts = Array.from({ length: GHOSTS }, (_, i) => {
    const g = el.disc.cloneNode(true); g.className = 'fxmt-ghost'; g.removeAttribute('style');
    Object.assign(g.style, { width: `${from.width}px`, height: `${from.height}px` });
    gsap.set(g, { x: from.left - s.left, y: from.top - s.top, opacity: GHOST_ALPHA * (1 - i / GHOSTS) });
    el.trail.append(g); return g;
  });
  const tl = gsap.timeline({ onComplete: () => ghosts.forEach((g) => g.remove()) });
  ghosts.forEach((g, i) => {
    tl.to(g, { x: to.left - s.left, y: to.top - s.top, scale: to.width / from.width, rotation: SPIN_TURN, duration: FLY, ease: 'power3.inOut' }, (i + 1) * GHOST_LAG)
      .to(g, { opacity: 0, duration: FLY * 0.5, ease: 'power1.in' }, (i + 1) * GHOST_LAG + FLY * 0.55);
  });
  tl.timeScale(speed);
  return tl;
}

/* button, mini player and screen-reader labels follow where the record is */
function writeLabel(el, inPlayer) {
  el.play.setAttribute('aria-pressed', String(inPlayer));
  el.play.lastElementChild.textContent = inPlayer ? 'Playing' : 'Play';
  el.mini.setAttribute('aria-label', inPlayer ? 'Mini player, Paper Moons playing. Send the record back to the sleeve' : 'Mini player, nothing playing');
  el.q('.fxmt-now b').textContent = inPlayer ? 'Slow Water' : 'Nothing playing';
  el.q('.fxmt-now span').textContent = inPlayer ? 'The Lanterns (sample)' : 'Press Play on a record';
  el.mini.querySelector('.fxmt-icon').outerHTML = inPlayer ? ICON_PAUSE : ICON_PLAY;
}


export async function mount(stage, ctx) {
  const [gsap, Flip] = await Promise.all([ctx.need('gsap'), ctx.need('Flip')]);
  if (ctx.mini) stage.classList.add('fx-mini');
  const el = buildDom(stage, ctx);
  if (ctx.reduced) el.root.classList.add('fxmt-still');
  let speed = ctx.speed; let inPlayer = false; let flip = null; let trail = null; let timer = 0; let flights = 0;

  const label = () => writeLabel(el, inPlayer);

  const move = (toPlayer) => {
    if (toPlayer === inPlayer) return;
    if (flip) flip.progress(1); if (trail) trail.progress(1);
    const target = toPlayer ? el.slot : el.dock;
    const from = el.disc.getBoundingClientRect();
    const state = Flip.getState(el.disc);
    target.append(el.disc); inPlayer = toPlayer; flights++; label();
    if (ctx.reduced) return;
    const to = el.disc.getBoundingClientRect();
    trail = launchGhosts(gsap, el, from, to, speed);
    flip = Flip.from(state, { duration: FLY, ease: 'power3.inOut', scale: true, absolute: true, zIndex: 6,
      onUpdate: () => { ctx.frames.count++; } });
    flip.fromTo(el.disc.firstElementChild, { rotation: 0 }, { rotation: SPIN_TURN, duration: FLY, ease: 'power3.inOut' }, 0);
    flip.timeScale(speed);
  };

  const onClick = (e) => {
    if (e.target.closest('.fxmt-play')) move(!inPlayer);
    else if (e.target.closest('.fxmt-mini') && inPlayer) move(false);
  };
  const onVis = () => el.root.classList.toggle('fxmt-paused', document.hidden);
  el.root.addEventListener('click', onClick); document.addEventListener('visibilitychange', onVis);

  const reset = () => {
    clearInterval(timer);
    if (flip) flip.kill(); if (trail) trail.progress(1);
    el.dock.append(el.disc); gsap.set(el.disc, { clearProps: 'all' }); gsap.set(el.disc.firstElementChild, { clearProps: 'transform' });
    inPlayer = false; flights = 0; label();
    if (ctx.mini && !ctx.reduced) timer = setInterval(() => move(!inPlayer), (MINI_EVERY / speed) * 1000);
  };
  reset();

  return {
    replay: reset,
    play: () => move(true),
    back: () => move(false),
    setSpeed: (s) => { speed = s; if (flip) flip.timeScale(s); if (trail) trail.timeScale(s);
      if (ctx.mini && timer) { clearInterval(timer); timer = setInterval(() => move(!inPlayer), (MINI_EVERY / s) * 1000); } },
    setColors: () => {},
    state: () => ({ inPlayer, flights, ghosts: el.trail.children.length, running: !!((flip && flip.isActive()) || (trail && trail.isActive())),
      done: !(flip && flip.isActive()), parent: el.disc.parentElement.className }),
    destroy: () => { clearInterval(timer); if (flip) flip.kill(); if (trail) trail.kill(); el.root.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVis); el.style.remove(); el.root.remove(); stage.classList.remove('fx-mini'); },
  };
}
