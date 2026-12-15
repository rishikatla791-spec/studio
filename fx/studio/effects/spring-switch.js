/* fx/studio/effects/spring-switch.js: a billing switch on a real spring. The golden example for the motion room:
 * every part of the bar (README.md) is here. Built from motion-physics.md i4 ("the overshoot effect, from today to
 * deep") and a4 (bounce is earned: tap 0 to 0.2, keyboard 0, a throw keeps the finger speed).
 *
 * Parts, in order: the pill leads (an interruptible spring that stretches and lifts with its own speed), the labels
 * re-colour under it continuously (a clip that follows the pill), the digits follow 60 ms behind (only changed
 * digits roll, right to left), the second card 80 ms after the first, and the badge gets a kick when the pill
 * lands on it (a sticker, the one part allowed to wobble). */

import { reachTime, settleTime, cssLinear } from '../../motion/index.js';

const PLANS = [
  { name: 'Starter', monthly: '14', yearly: '11', perks: ['3 projects', 'Every look and type set', 'Email help'] },
  { name: 'Studio', monthly: '36', yearly: '29', perks: ['Unlimited projects', 'Motion library and Tune', 'Priority help'] },
];
const PERIODS = ['Monthly', 'Yearly'];
const FOLLOW_MS = 60;
const SECOND_CARD_MS = 80;
const STRETCH_AT = 1600;
const LIFT_AT = 1200;
const BADGE_KICK = 2.4;

const ms = (config, fraction) => Math.round((fraction ? reachTime(config, fraction) : settleTime(config)) * 1000);

export const meta = {
  id: 'spring-switch',
  title: 'Billing switch with a real spring',
  chapter: 'springs',
  means: 'The price changed because you picked another plan, and the switch feels like a physical thing you moved.',
  useFor: ['billing and plan switches', 'segmented controls with two to four options', 'view toggles'],
  notFor: ['tabs switched from the keyboard (the pill still moves, with no bounce)', 'a toolbar used all day', 'text being read'],
  seenIn: [
    { site: 'Apple', url: 'https://www.apple.com/airpods-pro/', took: 'springs for controls instead of curves; settle and bounce numbers in motion-physics.md a2' },
    { site: 'Material 3', url: 'https://m3.material.io/styles/motion/overview', took: 'a fast spatial spring for small parts (stiffness 1400, damping 0.9), motion-physics.md a3' },
  ],
  look: { palette: 'ice-morning', type: 'dev' },
  input: ['tap', 'drag', 'keys'],
  stage: { height: 'clamp(560px, 76svh, 800px)' },
  styles: true,
  params: [
    { key: 'bounce', label: 'Bounce', min: 0, max: 0.4, step: 0.05, value: 0.1, hint: 'Earned by momentum: taps 0 to 0.2, a throw at least 0.2. The keyboard always gets 0.' },
    { key: 'duration', label: 'Pace', min: 0.2, max: 0.9, step: 0.05, value: 0.35, unit: 's', hint: 'The spring period. Shorter is snappier.' },
    { key: 'stagger', label: 'Digit stagger', min: 0, max: 90, step: 5, value: 30, unit: 'ms', hint: '6 to 20% of a digit roll reads as one move.' },
    { key: 'stretch', label: 'Stretch at speed', min: 0, max: 0.12, step: 0.01, value: 0.04, hint: 'Squash along the motion, volume kept.' },
  ],
  variants: {
    calm: { bounce: 0, duration: 0.6, stagger: 50, stretch: 0 },
    crisp: { bounce: 0.1, duration: 0.35, stagger: 30, stretch: 0.04 },
    playful: { bounce: 0.2, duration: 0.5, stagger: 45, stretch: 0.1 },
  },
  curve: (p) => ({ duration: p.duration, bounce: p.bounce }),
  anatomy: (p) => {
    const pill = { duration: p.duration, bounce: p.bounce };
    const a = FOLLOW_MS;
    const b = FOLLOW_MS + SECOND_CARD_MS;
    const land = ms(pill, 0.8);
    return [
      { part: 'pill', label: `Pill: spring ${p.duration} s, bounce ${p.bounce}`, from: 0, to90: ms(pill, 0.9), to: ms(pill) },
      { part: 'digits-a', label: `Digits: ui spring, ${p.stagger} ms apart`, from: a, to90: a + ms('ui', 0.9), to: a + p.stagger + ms('ui') },
      { part: 'digits-b', label: 'Second card: 80 ms after the first', from: b, to90: b + p.stagger + ms('ui', 0.9), to: b + p.stagger + ms('ui') },
      { part: 'badge', label: 'Badge: a kick when the pill lands', from: land, to90: land + 160, to: land + ms('playful') },
    ];
  },
  phone: 'Cards stack, the switch goes full width and the pill follows the tab width. Dragging the pill works with a thumb; vertical swipes still scroll the page.',
  reduced: 'The pill moves at once and the new price fades in over 150 ms, so the change still reads without anything sliding or rolling.',
  cost: 'transform and clip-path only; one spring for the pill, one per changed digit and one for the badge, all on the shared ticker',
};

function digitColumn(digit) {
  const col = document.createElement('span');
  col.className = 'ss-col';
  const strip = document.createElement('span');
  strip.className = 'ss-strip';
  for (let n = 0; n < 10; n += 1) strip.append(Object.assign(document.createElement('span'), { textContent: String(n) }));
  col.append(strip);
  return { col, strip, digit: Number(digit), spring: null };
}

function card(plan, key) {
  const el = document.createElement('article');
  el.className = `ss-card${key === 'b' ? ' is-featured' : ''}`;
  el.innerHTML = `
    <header><h4>${plan.name}</h4>${key === 'b' ? '<span class="ss-tag">Most picked</span>' : ''}</header>
    <p class="ss-price"><span class="ss-sr" aria-live="polite">$${plan.monthly} per month, billed monthly</span><span class="ss-cur" aria-hidden="true">$</span><span class="ss-digits" data-part="digits-${key}" aria-hidden="true"></span><span class="ss-per" aria-hidden="true">/ month</span></p>
    <p class="ss-billed">Billed monthly</p>
    <ul class="ss-perks">${plan.perks.map((p) => `<li>${p}</li>`).join('')}</ul>
    <button class="ss-cta" type="button">Start with ${plan.name}</button>`;
  const digits = el.querySelector('.ss-digits');
  const cols = [...plan.monthly].map((d) => digitColumn(d));
  cols.forEach((c) => digits.append(c.col));
  return { el, cols, plan, price: el.querySelector('.ss-price'), billed: el.querySelector('.ss-billed'), sr: el.querySelector('.ss-sr') };
}

function switchMarkup() {
  const wrap = document.createElement('div');
  wrap.className = 'ss-switch';
  wrap.dataset.part = 'switch';
  const tab = (i) => `<button type="button" role="tab" id="ss-tab-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${PERIODS[i]}${i === 1 ? ' <span class="ss-badge" data-part="badge">Save 20%</span>' : ''}</button>`;
  wrap.innerHTML = `
    <span class="ss-pill" data-part="pill"><span class="ss-pill-lift"></span></span>
    <div class="ss-labels" role="tablist" aria-label="Billing period">${tab(0)}${tab(1)}</div>
    <div class="ss-labels is-on" aria-hidden="true"><span>Monthly</span><span>Yearly <span class="ss-badge">Save 20%</span></span></div>`;
  return wrap;
}

export async function mount(stage, ctx) {
  const { motion, clock, signal } = ctx;
  let params = ctx.params;
  const root = document.createElement('div');
  root.className = `ss${ctx.reduced ? ' is-reduced' : ''}`;
  root.dataset.period = 'monthly';
  const sw = switchMarkup();
  const cards = [card(PLANS[0], 'a'), card(PLANS[1], 'b')];
  const grid = document.createElement('div');
  grid.className = 'ss-cards';
  cards.forEach((c) => grid.append(c.el));
  root.append(Object.assign(document.createElement('p'), { className: 'ss-note', textContent: 'Sample prices' }), sw, grid);
  stage.append(root);

  const pillEl = sw.querySelector('.ss-pill');
  const liftEl = sw.querySelector('.ss-pill-lift');
  const onLayer = sw.querySelector('.ss-labels.is-on');
  const tabs = [...sw.querySelectorAll('[role="tab"]')];
  const badges = [...sw.querySelectorAll('.ss-badge')];
  const pending = [];
  let width = 0;
  let selected = 0;

  /* the pill's look follows its own speed: stretch along the motion (volume kept), lift, and the label clip */
  const paint = (x, v) => {
    const speed = Math.min(1, Math.abs(v) / STRETCH_AT);
    const k = 1 + params.stretch * speed;
    const half = width / 2;
    const grow = (half * (k - 1)) / 2;
    pillEl.style.transform = `translate3d(${x}px, 0, 0) scale(${k}, ${1 / k})`;
    liftEl.style.opacity = Math.min(1, Math.abs(v) / LIFT_AT).toFixed(3);
    onLayer.style.clipPath = `inset(0 ${Math.max(0, width - x - half - grow)}px 0 ${Math.max(0, x - grow)}px round 999px)`;
  };
  const pill = motion.createSpring(0, { clock, duration: params.duration, bounce: params.bounce, precision: 0.05, onUpdate: paint });
  const badge = motion.createSpring(1, { clock, preset: 'playful', precision: 0.001, onUpdate: (s) => {
    badges.forEach((b) => { b.style.transform = `scale(${s.toFixed(4)})`; });
  } });
  cards.forEach((c) => c.cols.forEach((col) => {
    col.spring = motion.createSpring(col.digit, { clock, preset: 'ui', precision: 0.002, onUpdate: (v) => { col.strip.style.transform = `translate3d(0, ${-v}em, 0)`; } });
    col.spring.set(col.digit);
  }));

  const measure = () => {
    width = sw.getBoundingClientRect().width - 8;
    pillEl.style.width = `${width / 2}px`;
    pill.set(selected * (width / 2));
  };
  const ro = new ResizeObserver(measure);
  ro.observe(sw);
  measure();

  const later = (delayMs, fn) => { pending.push(motion.wait(clock, delayMs / 1000, fn)); };
  const rollCard = (c, startMs) => {
    const yearly = selected === 1;
    const next = yearly ? c.plan.yearly : c.plan.monthly;
    c.sr.textContent = `$${next} per month, ${yearly ? 'billed yearly' : 'billed monthly'}`;
    c.billed.textContent = yearly ? `Billed yearly, $${Number(next) * 12} a year` : 'Billed monthly';
    let k = 0;
    for (let i = c.cols.length - 1; i >= 0; i -= 1) {
      const col = c.cols[i];
      const d = Number(next[i]);
      if (col.digit === d) continue;
      col.digit = d;
      if (ctx.reduced) { col.spring.set(d); continue; }
      later(startMs + params.stagger * k, () => col.spring.to(d));
      k += 1;
    }
    c.price.classList.remove('is-changing');
    void c.price.offsetWidth;
    c.price.classList.add('is-changing');
  };

  function select(i, { source = 'tap', velocity } = {}) {
    const changed = i !== selected;
    if (!changed && source !== 'drag') return;
    selected = i;
    tabs.forEach((t, n) => { t.setAttribute('aria-selected', String(n === i)); t.tabIndex = n === i ? 0 : -1; });
    root.dataset.period = PERIODS[i].toLowerCase();
    if (changed) pending.splice(0).forEach((cancel) => cancel());
    if (ctx.reduced) pill.set(i * (width / 2));
    else {
      const bounce = source === 'key' ? 0 : source === 'drag' ? Math.max(params.bounce, 0.2) : params.bounce;
      pill.configure({ duration: params.duration, bounce });
      pill.to(i * (width / 2), { velocity });
      if (i === 1 && changed) later(ms({ duration: params.duration, bounce }, 0.8), () => badge.to(1, { velocity: BADGE_KICK }));
    }
    if (!changed) return;
    rollCard(cards[0], FOLLOW_MS);
    rollCard(cards[1], FOLLOW_MS + SECOND_CARD_MS);
  }

  let dragged = false;
  tabs.forEach((t, i) => t.addEventListener('click', (e) => { if (!dragged) select(i, { source: e.detail === 0 ? 'key' : 'tap' }); }, { signal }));
  sw.addEventListener('keydown', (e) => {
    const map = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: tabs.length - 1 };
    if (!(e.key in map)) return;
    e.preventDefault();
    const i = Math.max(0, Math.min(tabs.length - 1, map[e.key]));
    tabs[i].focus();
    select(i, { source: 'key' });
  }, { signal });

  /* drag the pill: 1:1 after 8 px of slop, rubber band past the ends, release keeps the finger speed */
  let drag = null;
  const tracker = motion.createVelocityTracker();
  sw.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragged = false;
    drag = { x0: e.clientX, y0: e.clientY, start: pill.value, id: e.pointerId, live: false };
    tracker.reset();
    tracker.push(e.timeStamp, e.clientX);
  }, { signal });
  sw.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (!drag.live) {
      if (Math.abs(e.clientY - drag.y0) > 8 && Math.abs(dx) < 8) { drag = null; return; }
      if (Math.abs(dx) < 8) return;
      drag.live = true;
      dragged = true;
      drag.start = pill.value - dx;
      sw.setPointerCapture(e.pointerId);
      pill.stop();
    }
    tracker.push(e.timeStamp, e.clientX);
    const max = width / 2;
    const raw = drag.start + dx;
    const x = raw < 0 ? motion.rubber(raw, max) : raw > max ? max + motion.rubber(raw - max, max) : raw;
    pill.set(x);
    paint(x, tracker.velocity(e.timeStamp).vx);
  }, { signal });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const wasLive = drag.live;
    drag = null;
    if (!wasLive) return;
    const v = tracker.velocity(e.timeStamp).vx;
    const target = motion.nearestSnap(pill.value, v, [0, width / 2], 0.99);
    select(target === 0 ? 0 : 1, { source: 'drag', velocity: v });
    setTimeout(() => { dragged = false; }, 0);
  };
  sw.addEventListener('pointerup', release, { signal });
  sw.addEventListener('pointercancel', release, { signal });

  return {
    update(next) {
      params = next;
      if (pill.moving) pill.configure({ duration: next.duration, bounce: next.bounce });
    },
    replay() { select(selected ? 0 : 1); },
    /* turn it around mid-flight: the spring reverses from where it is, with its speed */
    interrupt() {
      const from = selected;
      select(from ? 0 : 1);
      later(140, () => select(from));
    },
    destroy() {
      pending.splice(0).forEach((cancel) => cancel());
      ro.disconnect();
      pill.destroy();
      badge.destroy();
      cards.forEach((c) => c.cols.forEach((col) => col.spring.destroy()));
    },
  };
}

export function code(p) {
  const pill = cssLinear({ duration: p.duration, bounce: p.bounce });
  const ui = cssLinear('ui');
  return {
    js: `import { createSpring, createVelocityTracker, nearestSnap, rubber, wait, ticker } from './fx/motion/index.js';

// The pill: an interruptible spring. A tap may bounce (${p.bounce}), the keyboard never does,
// a throw keeps the finger speed. It stretches along its motion and lifts while it moves.
const pill = createSpring(0, {
  duration: ${p.duration}, bounce: ${p.bounce}, precision: 0.05,
  onUpdate: (x, v) => {
    const k = 1 + ${p.stretch} * Math.min(1, Math.abs(v) / ${STRETCH_AT});   // squash and stretch, volume kept
    pillEl.style.transform = \`translate3d(\${x}px, 0, 0) scale(\${k}, \${1 / k})\`;
    liftEl.style.opacity = Math.min(1, Math.abs(v) / ${LIFT_AT});            // a pre-drawn shadow, faded in with speed
    const grow = (tab * (k - 1)) / 2;                          // the white labels follow the pill exactly
    onLabels.style.clipPath = \`inset(0 \${tab - x - grow}px 0 \${x - grow}px round 999px)\`;
  },
});

function select(i, { source = 'tap', velocity } = {}) {
  const bounce = source === 'key' ? 0 : source === 'drag' ? Math.max(${p.bounce}, 0.2) : ${p.bounce};
  pill.configure({ bounce });
  pill.to(i * tab, { velocity });                               // from where it is, with its speed
  wait(ticker, ${FOLLOW_MS / 1000}, () => rollDigits(cardA, prices.a[i]));     // the follower, ${FOLLOW_MS} ms behind
  wait(ticker, ${(FOLLOW_MS + SECOND_CARD_MS) / 1000}, () => rollDigits(cardB, prices.b[i]));
  if (i === 1) wait(ticker, 0.2, () => badge.to(1, { velocity: ${BADGE_KICK} }));  // a kick when it lands
}

// Each digit is a column of 0 to 9 on the ui spring. Only changed digits move, right to left.
function rollDigits(card, next) {
  let k = 0;
  for (let i = card.cols.length - 1; i >= 0; i--) {
    const col = card.cols[i];
    if (col.digit === +next[i]) continue;
    col.digit = +next[i];
    wait(ticker, (${p.stagger} * k++) / 1000, () => col.spring.to(col.digit));
  }
}
// col.spring = createSpring(d, { preset: 'ui', precision: 0.002,
//   onUpdate: (v) => (col.strip.style.transform = \`translate3d(0, \${-v}em, 0)\`) });

// Drag: 1:1 after 8 px, rubber band past the ends, then the side it would coast to.
// release: const v = tracker.velocity(e.timeStamp).vx;
//          select(nearestSnap(pill.value, v, [0, tab], 0.99) ? 1 : 0, { source: 'drag', velocity: v });`,
    css: `/* The same feel as CSS transitions. Right for simple cases, but a reversed CSS transition
   turns around as if it hit a wall: use the JavaScript spring when people can interrupt it. */
.switch-pill {
  transition: translate ${pill.ms}ms ${pill.easing};
}
.switch[data-period="yearly"] .switch-pill { translate: 100% 0; }

.digit-strip {            /* a column of 0 to 9, moved by -digit em */
  transition: translate ${ui.ms}ms ${ui.easing};
  transition-delay: ${FOLLOW_MS}ms;
}
.card + .card .digit-strip { transition-delay: ${FOLLOW_MS + SECOND_CARD_MS}ms; }

@media (prefers-reduced-motion: reduce) {
  .switch-pill, .digit-strip { transition: none; }
  .price { animation: fade-in 150ms ease-out; }
}`,
  };
}
