/* fx/effects/light-sweep.js: a "your card is ready" screen where a band of light runs diagonally across a dark metal card, then
 * rests (reel 1, #19: "Feels premium").
 * Technique: the shine is a tall, rotated gradient band inside the card (overflow hidden, screen blend) moved with transform only.
 * With a fine pointer the card tilts toward the pointer in 3D (GSAP quickTo on rotationX/Y) and the light band follows it. */

const SWEEP = 1.5;            /* s at 1x */
const ENTER = 0.8;
const TILT_X = 7;             /* deg */
const TILT_Y = 10;
const FOLLOW = 0.45;          /* s: how quickly tilt and light catch the pointer */

const css = `
.fxls-root { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 1.15fr; align-items: center; gap: 5cqw; padding: 6cqh 7cqw; font-family: var(--font-text, 'Plus Jakarta Sans', system-ui, sans-serif); }
.fxls-copy { display: grid; gap: 1.8cqh; max-width: 40ch; }
.fxls-top { display: flex; justify-content: space-between; font: 500 clamp(10px, 1.1cqw, 13px)/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .06em; text-transform: uppercase; color: var(--fx-muted); }
.fxls-h { margin: 0; font: 650 clamp(22px, 4.6cqw, 58px)/.98 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.035em; }
.fxls-p { margin: 0; font-size: clamp(12px, 1.4cqw, 17px); line-height: 1.5; color: var(--fx-ink); opacity: .78; }
.fxls-facts { display: flex; gap: 3cqw; padding-top: 1.4cqh; border-top: 1px solid var(--fx-line); font-size: clamp(11px, 1.2cqw, 14px); }
.fxls-facts span { display: grid; gap: 4px; } .fxls-facts small { color: var(--fx-muted); font: 500 .78em/1 var(--font-mono, monospace); letter-spacing: .06em; text-transform: uppercase; }
.fxls-stage3d { perspective: 1100px; display: grid; place-items: center; }
.fxls-card { position: relative; width: min(100%, calc(62cqh * 1.586)); aspect-ratio: 1.586; border-radius: 4.2cqmin; overflow: hidden; transform-style: preserve-3d; isolation: isolate;
  container-type: inline-size; color: #ECECEF;
  background: repeating-linear-gradient(92deg, rgb(255 255 255 / .025) 0 1px, transparent 1px 3px),
    linear-gradient(135deg, color-mix(in srgb, var(--fx-accent) 7%, #2C2C31) 0%, #111114 38%, color-mix(in srgb, var(--fx-accent) 5%, #232327) 62%, #0B0B0D 100%);
  box-shadow: 0 0 0 1px rgb(255 255 255 / .08) inset, 0 2.4cqh 5cqh rgb(0 0 0 / .4), 0 .6cqh 1.4cqh rgb(0 0 0 / .3); }
.fxls-face { position: absolute; inset: 0; padding: 6.5cqw 7cqw; display: grid; grid-template-rows: auto auto 1fr auto; }
.fxls-brand { display: flex; justify-content: space-between; align-items: center; font: 600 4.2cqw/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .22em; }
.fxls-brand b { font-weight: 600; color: color-mix(in srgb, var(--fx-accent) 70%, #FFFFFF); }
.fxls-brand small { font-size: 2.6cqw; letter-spacing: .16em; opacity: .55; }
.fxls-chiprow { display: flex; align-items: center; gap: 3cqw; margin-top: 6cqw; }
.fxls-chip { width: 12cqw; aspect-ratio: 1.3; border-radius: 1.6cqw; background: linear-gradient(135deg, color-mix(in srgb, var(--fx-accent) 30%, #F2E6C8), color-mix(in srgb, var(--fx-accent) 25%, #9C8A5C) 60%, color-mix(in srgb, var(--fx-accent) 20%, #E9DCB8));
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / .25); position: relative; }
.fxls-chip::before, .fxls-chip::after { content: ''; position: absolute; inset: 32% 0; border-block: 1px solid rgb(0 0 0 / .28); }
.fxls-chip::after { inset: 0 38%; border-block: 0; border-inline: 1px solid rgb(0 0 0 / .28); }
.fxls-nfc { width: 5cqw; height: 5cqw; opacity: .6; }
.fxls-name { align-self: end; font: 650 7.2cqw/1 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: .01em; text-transform: uppercase; }
.fxls-foot { display: flex; justify-content: space-between; align-items: end; margin-top: 3cqw; font: 500 3cqw/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .14em; opacity: .72; }
.fxls-shine { position: absolute; top: -60%; left: 0; width: 46%; height: 220%; pointer-events: none; mix-blend-mode: screen; z-index: 2;
  background: linear-gradient(90deg, transparent 0%, rgb(255 255 255 / .05) 25%, rgb(255 255 255 / .34) 47%, rgb(255 255 255 / .85) 50%, rgb(255 255 255 / .34) 53%, rgb(255 255 255 / .05) 75%, transparent 100%);
  transform-origin: 50% 50%; will-change: transform; }
.fxls-edge { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 3; box-shadow: inset 0 1px 0 rgb(255 255 255 / .18); }
@container (max-aspect-ratio: 1/1) {
  .fxls-root { grid-template-columns: 1fr; grid-template-rows: auto auto; align-content: center; gap: 4cqh; padding: 6cqw; }
  .fxls-card { width: 100%; } .fxls-h { font-size: clamp(22px, 9cqw, 44px); }
}
@container (max-height: 320px) { .fxls-p, .fxls-facts { display: none; } }
.fx-mini .fxls-copy { display: none; } .fx-mini.fxls-host .fxls-root { grid-template-columns: 1fr; padding: 8cqh 10cqw; }
`;

const nfc = '<svg class="fxls-nfc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 8.5a5 5 0 0 1 0 7M11.5 6a8.5 8.5 0 0 1 0 12M15 3.5a12 12 0 0 1 0 17"/></svg>';

function buildDom(stage) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxls-root';
  root.innerHTML = `<div class="fxls-copy"><div class="fxls-top"><span>Cards</span><span>Card 4 of 4</span></div>
      <h3 class="fxls-h">Your card is ready</h3>
      <p class="fxls-p">Your last card for the spring tour. It pays for fuel, merch and the café, and takes its quarter of every split. (sample)</p>
      <div class="fxls-facts"><span><small>Split</small>4 ways, 25% each</span><span><small>Arrives</small>In 3 days</span></div></div>
    <div class="fxls-stage3d"><div class="fxls-card" role="img" aria-label="Dark metal debit card for The Lanterns, Alex Morgan, ending 4321 (sample)">
      <div class="fxls-face"><div class="fxls-brand"><span>HALF<b>LIGHT</b></span><small>DEBIT</small></div>
        <div class="fxls-chiprow"><span class="fxls-chip"></span>${nfc}</div>
        <div class="fxls-name">The Lanterns</div>
        <div class="fxls-foot"><span>ALEX MORGAN (SAMPLE)</span><span>•••• 4321</span></div></div>
      <div class="fxls-shine"></div><div class="fxls-edge"></div></div></div>`;
  stage.append(style, root);
  const q = (s) => root.querySelector(s);
  return { style, root, card: q('.fxls-card'), shine: q('.fxls-shine'), wrap: q('.fxls-stage3d'), copy: root.querySelectorAll('.fxls-copy > *') };
}

/* the band's travel in px: from fully off the left edge to fully off the right */
function travel(el) {
  const cw = el.card.offsetWidth; const sw = el.shine.offsetWidth;
  return { from: -sw * 1.6, to: cw + sw * 0.6 };
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  if (ctx.mini) stage.classList.add('fx-mini', 'fxls-host');
  const el = buildDom(stage);
  let speed = ctx.speed; let tl = null; let done = false; let sweeps = 0; let hovering = false;
  const fine = !ctx.reduced && !ctx.mini && matchMedia('(pointer: fine)').matches;
  gsap.set(el.shine, { rotation: 22, x: travel(el).from });

  const play = () => {
    if (tl) tl.kill();
    done = false;
    const t = travel(el);
    if (ctx.reduced) { gsap.set(el.shine, { x: t.to }); gsap.set([el.card, el.copy], { autoAlpha: 1, y: 0 }); done = true; return; }
    tl = gsap.timeline({ onUpdate: () => { ctx.frames.count++; }, onComplete: () => { done = true; sweeps++; },
      repeat: ctx.mini ? -1 : 0, repeatDelay: 1.1 });
    tl.fromTo(el.card, { y: 28, rotationX: 14, autoAlpha: 0 }, { y: 0, rotationX: 0, autoAlpha: 1, duration: ENTER, ease: 'power3.out' }, 0)
      .fromTo(el.copy, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.06, ease: 'power3.out' }, 0.05)
      .fromTo(el.shine, { x: t.from }, { x: t.to, duration: SWEEP, ease: 'power2.inOut' }, ENTER * 0.55);
    tl.timeScale(speed);
  };

  /* pointer: tilt toward it and let the light follow */
  const rx = gsap.quickTo(el.card, 'rotationX', { duration: FOLLOW, ease: 'power3.out' });
  const ry = gsap.quickTo(el.card, 'rotationY', { duration: FOLLOW, ease: 'power3.out' });
  const sx = gsap.quickTo(el.shine, 'x', { duration: FOLLOW, ease: 'power3.out' });
  const onMove = (e) => {
    if (tl && tl.isActive()) return;
    const r = el.card.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    hovering = true; rx(-ny * TILT_X); ry(nx * TILT_Y);
    sx(el.card.offsetWidth * (0.5 + nx * 0.42) - el.shine.offsetWidth / 2);
  };
  const onLeave = () => { if (!hovering) return; hovering = false; rx(0); ry(0); sx(travel(el).to); };
  if (fine) { el.wrap.addEventListener('pointermove', onMove); el.wrap.addEventListener('pointerleave', onLeave); }

  await document.fonts?.ready;
  play();

  return {
    replay: play,
    setSpeed: (s) => { speed = s; if (tl) tl.timeScale(s); },
    setColors: () => {},
    state: () => ({ done, sweeps, running: !!(tl && tl.isActive()), shineX: Math.round(gsap.getProperty(el.shine, 'x')),
      cardW: el.card.offsetWidth, tiltX: +gsap.getProperty(el.card, 'rotationX').toFixed(2), tiltY: +gsap.getProperty(el.card, 'rotationY').toFixed(2), pointer: fine }),
    destroy: () => { if (tl) tl.kill(); gsap.killTweensOf([el.card, el.shine, el.copy]);
      el.wrap.removeEventListener('pointermove', onMove); el.wrap.removeEventListener('pointerleave', onLeave);
      el.style.remove(); el.root.remove(); stage.classList.remove('fx-mini', 'fxls-host'); },
  };
}
