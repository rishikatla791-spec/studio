/* fx/effects/overshoot.js: a billing switch whose pill springs past its target and settles, while the price rolls and the card
 * gives a small bounce (reel 1, #18: "Feels less robotic").
 * Technique: GSAP back.out on the pill's x and width (it overshoots, then settles). The price is an odometer: every digit is a
 * column of 0 to 9 moved by yPercent, staggered right to left with the same overshoot. A real tablist with roving focus. */

const PLANS = [
  { id: 'monthly', tab: 'Monthly', price: 6.67, per: 'a month', note: 'Billed monthly. Cancel any time.', perks: ['Unlimited beds', 'Crop rotation plans', 'Harvest journal'] },
  { id: 'yearly', tab: 'Yearly', price: 64, per: 'a year', note: 'Billed once a year. 2 months free.', perks: ['Everything in Monthly', 'Seed swap access', 'Priority help'] },
  { id: 'lifetime', tab: 'Lifetime', price: 149, per: 'once', note: 'Pay once, keep it for good.', perks: ['Everything in Yearly', 'Every future feature', 'Founding gardener badge'] },
];
const INT_SLOTS = 3;
const PILL = { duration: 0.62, ease: 'back.out(2.2)' };
const ROLL = { duration: 0.8, ease: 'back.out(1.6)', stagger: 0.05 };
const BOUNCE = { from: 0.965, duration: 0.6, ease: 'back.out(3.2)' };
const DEMO_DELAY = 0.9;       /* s before the demo switch on mount and replay */
const MINI_EVERY = 1.7;

const css = `
.fxov-root { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 4cqh; padding: 5cqh 5cqw; font-family: var(--font-text, 'Plus Jakarta Sans', system-ui, sans-serif); }
.fxov-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 1.4cqw 2cqw; }
.fxov-tabs { position: relative; display: inline-flex; padding: 5px; border-radius: 99px; background: color-mix(in srgb, var(--fx-ink) 9%, var(--fx-bg)); box-shadow: inset 0 0 0 1px var(--fx-line); }
.fxov-pill { position: absolute; left: 0; top: 5px; bottom: 5px; width: 0; border-radius: 99px; background: var(--fx-ink); box-shadow: 0 4px 14px rgb(0 0 0 / .18); }
.fxov-tab { position: relative; z-index: 1; min-height: 44px; min-width: 44px; padding: 0 clamp(14px, 2.2cqw, 26px); border: 0; border-radius: 99px; background: transparent;
  color: var(--fx-muted); font: 600 clamp(12px, 1.7cqw, 19px)/1 var(--font-text, system-ui, sans-serif); cursor: pointer; transition: color .15s; }
.fxov-tab[aria-selected="true"] { color: var(--fx-bg); }
.fxov-tab:focus-visible { outline-offset: -3px; }
.fxov-free { padding: 6px 10px; border-radius: 99px; background: color-mix(in srgb, var(--fx-accent) 20%, var(--fx-bg)); color: var(--fx-ink); font: 500 clamp(10px, 1.1cqw, 13px)/1 var(--font-mono, 'Geist Mono', monospace); }
.fxov-card { width: min(92cqw, 780px); display: grid; gap: 1.6cqh; padding: clamp(16px, 3.4cqmin, 34px); border-radius: clamp(12px, 2.4cqmin, 22px); background: color-mix(in srgb, var(--fx-ink) 4%, var(--fx-bg));
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--fx-ink) 70%, var(--fx-bg)); transform-origin: 50% 0; }
.fxov-plan { font: 600 clamp(13px, 2cqw, 24px)/1.2 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); }
.fxov-plan span { display: block; margin-top: 4px; font: 400 clamp(11px, 1.2cqw, 14px)/1.3 var(--font-text, system-ui, sans-serif); color: var(--fx-muted); }
.fxov-priceRow { display: flex; align-items: baseline; gap: .6em; }
.fxov-price > .fxov-slot, .fxov-price { line-height: 1.15; }
.fxov-price { display: inline-flex; font: 650 clamp(34px, 12cqmin, 120px)/1 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
.fxov-slot { display: inline-block; height: 1.15em; overflow: hidden; width: .6em; text-align: center; mask-image: linear-gradient(transparent, #000 18%, #000 82%, transparent); }
.fxov-col { display: grid; } .fxov-col span { height: 1.15em; line-height: 1.15; }
.fxov-per { font-size: clamp(12px, 1.3cqw, 15px); color: var(--fx-muted); }
.fxov-note { margin: 0; font-size: clamp(11px, 1.35cqw, 15px); color: var(--fx-muted); }
.fxov-perks { display: flex; flex-wrap: wrap; gap: .5em 1.6em; margin: 0; padding: 1.4cqh 0 0; list-style: none; border-top: 1px solid var(--fx-line); font-size: clamp(11px, 1.4cqw, 16px); }
.fxov-sample { font: 500 10px/1 var(--font-mono, 'Geist Mono', monospace); color: var(--fx-muted); letter-spacing: .06em; text-transform: uppercase; }
@container (max-height: 300px) { .fxov-note, .fxov-perks, .fxov-free, .fxov-sample { display: none; } .fxov-root { gap: 2cqh; } }
.fx-mini .fxov-free, .fx-mini .fxov-note, .fx-mini .fxov-perks, .fx-mini .fxov-sample { display: none; }
`;

const digitsOf = (price) => {
  const [i, f] = price.toFixed(2).split('.');
  return { int: i.padStart(INT_SLOTS, ' ').split(''), frac: f.split('') };
};
const column = () => `<span class="fxov-slot"><span class="fxov-col">${Array.from({ length: 10 }, (_, d) => `<span>${d}</span>`).join('')}</span></span>`;

let uidSeq = 0;
function buildDom(stage) {
  const uid = ++uidSeq;
  const style = document.createElement('style'); style.textContent = css;
  const root = document.createElement('div'); root.className = 'fxov-root';
  root.innerHTML = `<div class="fxov-head"><div class="fxov-tabs" role="tablist" aria-label="Billing period"><span class="fxov-pill" aria-hidden="true"></span>
      ${PLANS.map((p, i) => `<button type="button" class="fxov-tab" role="tab" id="fxov-t${uid}-${i}" aria-controls="fxov-p${uid}" aria-selected="false" tabindex="-1">${p.tab}</button>`).join('')}</div>
      <span class="fxov-free">Yearly: 2 months free</span></div>
    <div class="fxov-card" role="tabpanel" id="fxov-p${uid}"><div class="fxov-plan">Grower<span>A garden or a full allotment</span></div>
      <div class="fxov-priceRow"><span class="fxov-price" aria-hidden="true">£${column().repeat(INT_SLOTS)}.${column().repeat(2)}</span><span class="fxov-per"></span>
        <span class="fxov-sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></span></div>
      <p class="fxov-note"></p><ul class="fxov-perks"></ul><span class="fxov-sample">Sample prices</span></div>`;
  stage.append(style, root);
  const q = (s) => root.querySelector(s);
  return { style, root, q, tabs: [...root.querySelectorAll('.fxov-tab')], pill: q('.fxov-pill'), card: q('.fxov-card'),
    slots: [...root.querySelectorAll('.fxov-slot')], cols: [...root.querySelectorAll('.fxov-col')] };
}

function writeCopy(el, p, i) {
  el.q('.fxov-per').textContent = p.per;
  el.q('.fxov-note').textContent = p.note;
  el.q('.fxov-perks').innerHTML = p.perks.map((x) => `<li>${x}</li>`).join('');
  el.q('.fxov-sr').textContent = `£${p.price.toFixed(2)} ${p.per} (sample)`;
  el.card.setAttribute('aria-labelledby', el.tabs[i].id);
}

/* the odometer: each digit column rolls to its digit, right to left, with the same overshoot */
function rollTo(gsap, el, price, animate) {
  const d = digitsOf(price); const all = [...d.int, ...d.frac];
  const t = gsap.timeline();
  all.forEach((ch, k) => {
    const hide = ch === ' ';
    const at = animate ? (all.length - 1 - k) * ROLL.stagger : 0;
    t.to(el.cols[k], { yPercent: hide ? 0 : -Number(ch) * 10, duration: animate ? ROLL.duration : 0, ease: ROLL.ease }, at)
      .to(el.slots[k], { width: hide ? '0em' : '0.6em', opacity: hide ? 0 : 1, duration: animate ? 0.4 : 0, ease: 'power3.out' }, at);
  });
  return t;
}

/* tabs: click, arrows (wrapping), Home and End; returns the unbind */
function bindTabs(tablist, el, getActive, pick) {
  const onClick = (e) => { const t = e.target.closest('.fxov-tab'); if (t) pick(el.tabs.indexOf(t)); };
  const onKey = (e) => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; const n = PLANS.length;
    const i = k ? (getActive() + k + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (i === null) return;
    e.preventDefault(); pick(i);
  };
  tablist.addEventListener('click', onClick); tablist.addEventListener('keydown', onKey);
  return () => { tablist.removeEventListener('click', onClick); tablist.removeEventListener('keydown', onKey); };
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  if (ctx.mini) stage.classList.add('fx-mini');
  const el = buildDom(stage);
  let speed = ctx.speed; let active = 0; let tl = null; let demo = null; let timer = 0; let switches = 0;

  const pillTarget = (i) => ({ x: el.tabs[i].offsetLeft, width: el.tabs[i].offsetWidth });
  const select = (i, { focus = false, animate = !ctx.reduced } = {}) => {
    if (tl) tl.progress(1).kill();                    /* finish the last switch, then drop it so nothing lingers on the ticker */
    const p = PLANS[i]; const changed = i !== active; active = i; if (changed) switches++;
    el.tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    if (focus) el.tabs[i].focus();
    writeCopy(el, p, i);
    tl = gsap.timeline({ onUpdate: () => { ctx.frames.count++; } });
    tl.to(el.pill, animate ? { ...pillTarget(i), ...PILL } : { ...pillTarget(i), duration: 0 }, 0)
      .add(rollTo(gsap, el, p.price, animate), 0);
    if (animate) tl.fromTo(el.card, { scale: BOUNCE.from }, { scale: 1, duration: BOUNCE.duration, ease: BOUNCE.ease }, 0.06);
    tl.timeScale(speed);
  };

  const tablist = el.q('.fxov-tabs');
  const unbind = bindTabs(tablist, el, () => active, (i) => select(i, { focus: true }));
  const ro = new ResizeObserver(() => gsap.set(el.pill, pillTarget(active))); ro.observe(tablist);

  const start = () => {
    if (demo) demo.kill(); clearInterval(timer);
    active = 0; switches = 0; select(0, { animate: false });
    if (ctx.reduced) return;
    gsap.fromTo(el.card, { y: 20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: 'power3.out' });
    demo = gsap.delayedCall(DEMO_DELAY / speed, () => select(1));
    if (ctx.mini) timer = setInterval(() => select((active + 1) % PLANS.length), (MINI_EVERY / speed) * 1000);
  };
  await document.fonts?.ready;
  start();

  return {
    replay: start,
    select: (i) => select(i),
    setSpeed: (s) => { speed = s; if (tl) tl.timeScale(s); },
    setColors: () => {},
    state: () => ({ active: PLANS[active].tab, switches, price: el.q('.fxov-sr').textContent,
      pillX: Math.round(gsap.getProperty(el.pill, 'x')), tabX: el.tabs[active].offsetLeft,
      running: !!(tl && tl.isActive()), done: !(tl && tl.isActive()) }),
    destroy: () => { if (tl) tl.kill(); if (demo) demo.kill(); clearInterval(timer); ro.disconnect(); gsap.killTweensOf(el.card);
      unbind();
      el.style.remove(); el.root.remove(); stage.classList.remove('fx-mini'); },
  };
}
