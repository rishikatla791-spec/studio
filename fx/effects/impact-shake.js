/* fx/effects/impact-shake.js: Pay slams a PAID stamp onto an invoice and the impact shakes the paper (reel 1, #20: "Gives it weight").
 * Technique: the stamp falls from 2.4x scale with an accelerating ease (power4.in), so it lands hard; on contact the invoice runs a
 * decaying shake (an exponential envelope times two sines on x, y and a little rotation), an ink ring spreads, and the amount
 * swaps its due date for a Paid badge with an overshoot. */

const STAMP = { from: 2.4, rotFrom: -18, rotTo: -9, duration: 0.34 };
const SHAKE = { duration: 0.55, amp: 9, decay: 6.5, freq: 46, rot: 0.9 };   /* px, 1/s, rad/s, deg */
const RING = 0.6;
const MINI_LOOP = 2.6;      /* s between stamps on a card */

const css = `
.fxis-root { position: absolute; inset: 0; display: grid; place-items: center; padding: 3cqh 4cqw; font-family: var(--font-text, 'Plus Jakarta Sans', system-ui, sans-serif); }
.fxis-card { position: relative; width: min(92cqw, 66cqh); container-type: inline-size; display: grid; gap: 3.4cqw; padding: 6cqw 7cqw 5.4cqw; border-radius: 3.4cqw;
  background: var(--fxis-paper); color: var(--fxis-ink); box-shadow: 0 0 0 1px var(--fxis-line), 0 2cqh 5cqh rgb(0 0 0 / .18); will-change: transform; }
.fxis-from { display: flex; align-items: center; gap: 3cqw; font-size: 3.3cqw; line-height: 1.3; }
.fxis-from b { display: block; font-weight: 600; font-size: 3.6cqw; }
.fxis-from span span { color: var(--fxis-muted); }
.fxis-av { width: 9cqw; height: 9cqw; flex: none; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--fx-accent) 18%, var(--fxis-paper)); font: 600 3.2cqw/1 var(--font-mono, monospace); }
.fxis-amtRow { display: flex; justify-content: space-between; align-items: center; gap: 3cqw; }
.fxis-amt { font: 650 10.5cqw/1 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.04em; }
.fxis-amt small { font-size: .45em; letter-spacing: 0; }
.fxis-badge { position: relative; padding: 1.4cqw 2.6cqw; border-radius: 99px; font: 600 2.9cqw/1 var(--font-text, system-ui, sans-serif); white-space: nowrap;
  background: color-mix(in srgb, var(--fxis-ink) 7%, var(--fxis-paper)); color: var(--fxis-muted); }
.fxis-badge.is-paid { background: var(--fx-accent); color: var(--fx-on-accent); }
.fxis-meta { margin-top: -2cqw; font: 500 2.8cqw/1.3 var(--font-mono, 'Geist Mono', monospace); color: var(--fxis-muted); }
.fxis-lines { position: relative; display: grid; gap: 0; margin: 0; padding: 0; list-style: none; font-size: 3.3cqw; }
.fxis-lines li { display: flex; justify-content: space-between; gap: 3cqw; padding: 2.4cqw 0; border-top: 1px solid var(--fxis-line); }
.fxis-lines li span:first-child small { display: block; color: var(--fxis-muted); font-size: .85em; margin-top: 2px; }
.fxis-lines li.fxis-total { font-weight: 650; border-top: 1.5px solid var(--fxis-ink); }
.fxis-pay { min-height: 44px; height: 11cqw; max-height: 56px; border: 0; border-radius: 2.4cqw; background: var(--fxis-ink); color: var(--fxis-paper); font: 600 max(13px, 3.6cqw)/1 var(--font-text, system-ui, sans-serif);
  cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; transition: transform .15s, opacity .15s; }
.fxis-pay:hover:not(:disabled) { transform: translateY(-1px); }
.fxis-pay:active:not(:disabled) { transform: scale(.98); }
.fxis-pay:disabled { cursor: default; opacity: .55; }
.fxis-stamp { position: absolute; left: 50%; top: 57%; z-index: 3; width: 74cqw; margin-left: -37cqw; margin-top: -17cqw; padding: 2.6cqw 0 2.4cqw; display: grid; justify-items: center; gap: .6cqw;
  border: 1.8cqw double var(--fx-accent); border-radius: 3cqw; color: var(--fx-accent); visibility: hidden; pointer-events: none;
  -webkit-mask: var(--fxis-grain) center / 74cqw auto; mask: var(--fxis-grain) center / 74cqw auto; background: color-mix(in srgb, var(--fx-accent) 6%, transparent); }
.fxis-stamp b { font: 800 21cqw/.9 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: .02em; }
.fxis-stamp span { font: 700 4.2cqw/1 var(--font-mono, 'Geist Mono', monospace); letter-spacing: .3em; }
.fxis-ring { position: absolute; left: 50%; top: 57%; z-index: 2; width: 78cqw; height: 36cqw; margin: -18cqw 0 0 -39cqw; border-radius: 4cqw; border: 2px solid var(--fx-accent); opacity: 0; pointer-events: none; }
.fxis-sample { font: 500 2.5cqw/1 var(--font-mono, monospace); letter-spacing: .06em; text-transform: uppercase; color: var(--fxis-muted); text-align: center; }
@container (max-height: 300px) { .fxis-lines li:not(.fxis-total), .fxis-meta, .fxis-sample { display: none; } .fxis-card { width: min(92cqw, 100cqh); } }
.fx-mini .fxis-card { width: min(70cqw, 92cqh); }
`;

/* an ink-grain mask so the stamp reads as a rubber stamp, not a flat box */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="140"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.75"/></filter><rect width="300" height="140" filter="url(#n)"/></svg>')}")`;

function tones(c, mix) {
  const paper = c.dark ? mix(c.bg, c.ink, 0.08) : mix(c.bg, '#FFFFFF', 0.75);
  const ink = c.dark ? c.ink : '#16161A';
  return { paper, ink, muted: mix(paper, ink, 0.55), line: mix(paper, ink, 0.14) };
}
function paint(stage, c, mix) {
  const t = tones(c, mix);
  stage.style.setProperty('--fxis-paper', t.paper); stage.style.setProperty('--fxis-ink', t.ink);
  stage.style.setProperty('--fxis-muted', t.muted); stage.style.setProperty('--fxis-line', t.line);
  stage.style.setProperty('--fxis-grain', GRAIN);
}

function buildDom(stage) {
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxis-root';
  const lines = [['Brand workshop', '2 days x $800.00', '$1,600.00'], ['Type licences', '4 weights', '$480.00'], ['Print proofs and delivery', 'One trip, Dec 21', '$400.00']];
  root.innerHTML = `<article class="fxis-card" aria-label="Invoice 0142 (sample)">
      <div class="fxis-from"><span class="fxis-av" aria-hidden="true">SN</span><span><b>Studio North</b><span>to Fernhill Bakery, 21 Alder St</span></span></div>
      <div class="fxis-amtRow"><span class="fxis-amt">$2,480<small>.00</small></span><span class="fxis-badge" role="status">Due Dec 23</span></div>
      <div class="fxis-meta">Invoice #0142 · Sent Dec 9 · Net 14</div>
      <ul class="fxis-lines">${lines.map(([a, b, v]) => `<li><span>${a}<small>${b}</small></span><span>${v}</span></li>`).join('')}
        <li class="fxis-total"><span>Total</span><span>$2,480.00</span></li></ul>
      <button type="button" class="fxis-pay">Pay $2,480.00</button>
      <div class="fxis-sample">Sample invoice</div>
      <div class="fxis-ring" aria-hidden="true"></div><div class="fxis-stamp" aria-hidden="true"><b>PAID</b><span>DEC 09 2026</span></div></article>`;
  stage.append(style, root);
  const q = (s) => root.querySelector(s);
  return { style, root, card: q('.fxis-card'), stamp: q('.fxis-stamp'), ring: q('.fxis-ring'), badge: q('.fxis-badge'), pay: q('.fxis-pay') };
}

/* the shake: an exponentially decaying wobble on x, y and rotation */
function shakeTween(gsap, card, ctx) {
  const p = { t: 0 };
  return gsap.to(p, { t: 1, duration: SHAKE.duration, ease: 'none', onUpdate: () => {
    const s = p.t * SHAKE.duration; const env = Math.exp(-SHAKE.decay * s);
    gsap.set(card, { x: SHAKE.amp * env * Math.sin(SHAKE.freq * s), y: SHAKE.amp * 0.55 * env * Math.cos(SHAKE.freq * 1.3 * s + 0.6),
      rotation: SHAKE.rot * env * Math.sin(SHAKE.freq * 0.8 * s + 1.1) });
    ctx.frames.count++;
  }, onComplete: () => gsap.set(card, { x: 0, y: 0, rotation: 0 }) });
}

/* badge, button and label for paid or due */
function writeStatus(el, paid) {
  el.badge.textContent = paid ? 'Paid Dec 9' : 'Due Dec 23'; el.badge.classList.toggle('is-paid', paid);
  el.pay.disabled = paid; el.pay.textContent = paid ? 'Paid' : 'Pay $2,480.00';
  el.card.setAttribute('aria-label', paid ? 'Invoice 0142 (sample), paid' : 'Invoice 0142 (sample)');
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  if (ctx.mini) stage.classList.add('fx-mini');
  paint(stage, ctx.colors, ctx.mix);
  const el = buildDom(stage);
  let speed = ctx.speed; let tl = null; let paid = false; let impacts = 0; let timer = 0;

  const markPaid = () => writeStatus(el, true);
  const pay = () => {
    if (paid) return;
    paid = true; impacts++;
    if (tl) tl.kill();
    if (ctx.reduced) { gsap.set(el.stamp, { visibility: 'visible', scale: 1, rotation: STAMP.rotTo, opacity: 1 }); markPaid(); return; }
    tl = gsap.timeline({ onUpdate: () => { ctx.frames.count++; } });
    tl.fromTo(el.stamp, { visibility: 'visible', scale: STAMP.from, rotation: STAMP.rotFrom, opacity: 0 },
      { scale: 1, rotation: STAMP.rotTo, opacity: 1, duration: STAMP.duration, ease: 'power4.in' })
      .add('hit')
      .add(shakeTween(gsap, el.card, ctx), 'hit')
      .to(el.stamp, { scaleX: 1.04, scaleY: 0.95, duration: 0.06, ease: 'power2.out', yoyo: true, repeat: 1 }, 'hit')
      .fromTo(el.ring, { opacity: 0.55, scale: 1, rotation: STAMP.rotTo }, { opacity: 0, scale: 1.35, duration: RING, ease: 'power3.out', immediateRender: false }, 'hit')
      .add(markPaid, 'hit')
      .fromTo(el.badge, { scale: 0.6 }, { scale: 1, duration: 0.55, ease: 'back.out(3)', immediateRender: false }, 'hit+=0.05');
    tl.timeScale(speed);
  };
  const reset = () => {
    if (tl) tl.kill(); clearTimeout(timer);
    paid = false;
    gsap.set(el.stamp, { visibility: 'hidden', scale: 1, rotation: 0, opacity: 0 }); gsap.set(el.ring, { opacity: 0 });
    gsap.set(el.card, { x: 0, y: 0, rotation: 0 }); gsap.set(el.badge, { scale: 1 });
    writeStatus(el, false);
  };
  const miniLoop = () => { reset(); timer = setTimeout(() => { pay(); timer = setTimeout(miniLoop, (MINI_LOOP / speed) * 1000); }, (0.7 / speed) * 1000); };

  const onPay = () => pay();
  el.pay.addEventListener('click', onPay);
  const replay = () => { reset(); if (ctx.mini && !ctx.reduced) miniLoop(); };
  replay();

  return {
    replay,
    pay,
    setSpeed: (s) => { speed = s; if (tl) tl.timeScale(s); },
    setColors: (c) => paint(stage, c, ctx.mix),
    state: () => ({ paid, impacts, badge: el.badge.textContent, stampVisible: getComputedStyle(el.stamp).visibility === 'visible',
      stampScale: +gsap.getProperty(el.stamp, 'scale').toFixed(3), shakeX: +gsap.getProperty(el.card, 'x').toFixed(2),
      running: !!(tl && tl.isActive()), done: !(tl && tl.isActive()) }),
    destroy: () => { if (tl) tl.kill(); clearTimeout(timer); el.pay.removeEventListener('click', onPay); el.style.remove(); el.root.remove();
      ['--fxis-paper', '--fxis-ink', '--fxis-muted', '--fxis-line', '--fxis-grain'].forEach((v) => stage.style.removeProperty(v)); stage.classList.remove('fx-mini'); },
  };
}
