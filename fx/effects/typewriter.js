/* fx/effects/typewriter.js: an AI chat box whose reply types out character by character with a caret
 * (reel 1, #13: "For AI chat replies"). Pick a prompt chip: the prompt types into the input, sends as a
 * bubble, a short "thinking" pause, then the reply types with longer pauses at commas and full stops. */

const CHAR = 0.026;          /* s per character of the reply */
const JITTER = 0.018;        /* s of random variation per character */
const PROMPT_CHAR = 0.03;    /* s per character while the prompt types into the input */
const PAUSE_COMMA = 0.22;    /* s extra after , ; : */
const PAUSE_STOP = 0.42;     /* s extra after . ? ! */
const THINK = 0.75;          /* s the thinking dots show */
const HOLD = 0.25;           /* s between typing the prompt and sending it */
const KEEP = 4;              /* messages kept in the thread */

const CHIPS = [
  { key: 'app', label: 'App', prompt: 'I want to build an app',
    reply: 'Great choice. Let\'s start with the core screens: sign in, a home feed and settings. Tell me who it\'s for, and I\'ll sketch the first flow.' },
  { key: 'dashboard', label: 'Dashboard', prompt: 'I want to build a dashboard',
    reply: 'Nice. First, which numbers matter most? I\'d lead with three key stats, one trend chart and a table you can filter. Shall I draft the layout?' },
  { key: 'website', label: 'Website', prompt: 'I want to build a website',
    reply: 'Let\'s do it. You\'ll want a clear hero, a short story about what you do, and one call to action. What should a visitor do first?' },
  { key: 'mobile', label: 'Mobile app', prompt: 'I want to build a mobile app',
    reply: 'A mobile app it is. I\'ll plan thumb friendly tabs, a quick onboarding and offline support. iPhone, Android, or both?' },
  { key: 'store', label: 'Online store', prompt: 'I want to build an online store',
    reply: 'Lovely. We\'ll set up products, a cart and a simple checkout. Roughly how many products are you starting with?' },
];
const FREE_REPLY = 'Sounds good. Tell me a little more about who it\'s for, and I\'ll put together a first plan.';

const ICONS = {
  app: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  dashboard: '<path d="M4 20V12h4v8zM10 20V5h4v15zM16 20v-6h4v6z"/>',
  website: '<path d="M3 5h18v14H3zM3 9h18" fill="none" stroke="currentColor" stroke-width="2"/>',
  mobile: '<path d="M7 3h10v18H7z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11 17h2v2h-2z"/>',
  store: '<path d="M4 12V4h8l8 8-8 8z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.5 6.5h2v2h-2z"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${ICONS[k]}</svg>`;

const css = `
.fxtw-wrap { position: absolute; inset: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto auto; gap: 2.4cqmin; padding: 4cqmin 5cqmin;
  width: min(100%, 880px); margin-inline: auto; font: 400 clamp(12px, 1.2cqw + 6px, 20px)/1.45 'Plus Jakarta Sans', system-ui, sans-serif; color: var(--fx-ink); }
.fxtw-thread { display: flex; flex-direction: column; justify-content: flex-end; gap: 1.2em; overflow: hidden; min-height: 0; padding-top: 4px; }
.fxtw-user { align-self: flex-end; max-width: 78%; padding: .6em 1em; border-radius: 1.2em 1.2em .3em 1.2em; background: var(--fx-accent); color: var(--fx-on-accent); transform-origin: 100% 100%; }
.fxtw-bot { align-self: flex-start; display: grid; grid-template-columns: auto 1fr; gap: .7em; max-width: 92%; }
.fxtw-av { width: 1.7em; height: 1.7em; border-radius: 50%; background: var(--fx-accent); display: grid; place-items: center; color: var(--fx-on-accent); }
.fxtw-av svg { width: 60%; height: 60%; }
.fxtw-txt { padding-top: .1em; white-space: pre-wrap; }
.fxtw-caret { display: inline-block; width: 2px; height: 1.15em; margin-left: 2px; vertical-align: -.2em; background: var(--fx-accent); }
.fxtw-caret.is-blink { animation: fxtw-blink calc(1s / var(--fx-speed, 1)) steps(1, end) 4 forwards; }
@keyframes fxtw-blink { 0% { opacity: 1; } 50% { opacity: 0; } 100% { opacity: 0; } }
.fxtw-dots { display: inline-flex; gap: .3em; padding-top: .55em; }
.fxtw-dots i { width: .45em; height: .45em; border-radius: 50%; background: var(--fx-muted); }
.fxtw-box { display: grid; gap: .4em; padding: .55em .55em .55em 1em; border-radius: 1.2em; background: var(--tw-surface); border: 1px solid var(--fx-line);
  box-shadow: 0 1px 0 var(--fx-line), 0 10px 30px -18px rgba(0,0,0,.35); }
.fxtw-field { all: unset; box-sizing: border-box; width: 100%; min-height: 44px; font: inherit; color: var(--fx-ink); white-space: nowrap; overflow: hidden; display: flex; align-items: center; }
.fxtw-field:focus-visible { outline: none; }
.fxtw-box:focus-within { border-color: var(--fx-accent); }
.fxtw-field::placeholder { color: var(--fx-muted); opacity: 1; }
.fxtw-field.is-faux:empty::before { content: attr(data-ph); color: var(--fx-muted); }
.fxtw-row { display: flex; align-items: center; justify-content: flex-end; gap: .4em; color: var(--fx-muted); }
.fxtw-pill { display: inline-flex; align-items: center; gap: .3em; padding: 0 .6em; height: 2.2em; font-size: .9em; color: var(--fx-ink); }
.fxtw-pill svg, .fxtw-mic svg { width: 1.1em; height: 1.1em; }
.fxtw-mic { display: grid; place-items: center; width: 2.2em; height: 2.2em; }
.fxtw-send { all: unset; box-sizing: border-box; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; background: var(--fx-accent); color: var(--fx-on-accent); cursor: pointer; }
.fxtw-send svg { width: 20px; height: 20px; }
.fxtw-chips { display: flex; gap: .5em; overflow-x: auto; scrollbar-width: none; padding: 2px; margin: -2px; }
.fxtw-chips::-webkit-scrollbar { display: none; }
.fxtw-chip { all: unset; box-sizing: border-box; flex: none; display: inline-flex; align-items: center; gap: .45em; min-height: 44px; padding: 0 1em; border-radius: 999px;
  border: 1px solid var(--fx-line); background: var(--tw-surface); color: var(--fx-ink); cursor: pointer; font-size: .92em;
  transition: border-color calc(150ms / var(--fx-speed, 1)) ease-out, transform calc(150ms / var(--fx-speed, 1)) ease-out; }
.fxtw-chip svg { width: 1em; height: 1em; color: var(--fx-accent); }
.fxtw-chip:hover { border-color: var(--fx-accent); }
.fxtw-chip:active { transform: scale(.97); }
.fxtw-chip[aria-pressed="true"] { border-color: var(--fx-accent); }
.fxtw-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.fx-reduced-tw .fxtw-chip, .fx-reduced-tw .fxtw-caret { transition: none; animation: none; }
.fx-mini .fxtw-wrap { grid-template-rows: minmax(0, 1fr) auto; font-size: 11px; padding: 10px 12px; gap: 8px; }
.fx-mini .fxtw-field { min-height: 26px; }
`;

const AV = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z"/></svg>';
const SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4"/></svg>';
const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';

function composerHTML(mini) {
  if (mini) return `<div class="fxtw-box"><span class="fxtw-field is-faux" data-ph="I want to build a..."></span></div>`;
  return `<form class="fxtw-box" novalidate>
    <input class="fxtw-field" type="text" placeholder="I want to build a..." aria-label="Message" autocomplete="off" maxlength="120">
    <div class="fxtw-row"><span class="fxtw-pill">Build ${CHEV}</span><span class="fxtw-mic">${MIC}</span>
      <button class="fxtw-send" type="submit" aria-label="Send message">${SEND}</button></div>
  </form>`;
}

function build(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxtw-wrap';
  const chips = ctx.mini ? '' : `<div class="fxtw-chips" role="group" aria-label="Prompt ideas">${CHIPS.map((c) =>
    `<button type="button" class="fxtw-chip" data-key="${c.key}" aria-pressed="false">${icon(c.key)}${c.label}</button>`).join('')}</div>`;
  wrap.innerHTML = `<div class="fxtw-thread" role="log" aria-live="polite" aria-label="Chat"></div>${composerHTML(ctx.mini)}${chips}`;
  stage.append(style, wrap);
  if (ctx.mini) stage.classList.add('fx-mini');
  if (ctx.reduced) stage.classList.add('fx-reduced-tw');
  return { style, wrap, thread: wrap.querySelector('.fxtw-thread'), form: wrap.querySelector('form'), field: wrap.querySelector('.fxtw-field'), chipBox: wrap.querySelector('.fxtw-chips') };
}

const surface = (c, mix) => (c.dark ? mix(c.bg, '#FFFFFF', 0.07) : mix(c.bg, '#FFFFFF', 0.72));

/* the delay after a character: longer at commas and full stops */
function charDelay(ch, next) {
  let d = CHAR + Math.random() * JITTER;
  if (',;:'.includes(ch)) d += PAUSE_COMMA;
  if ('.?!'.includes(ch) && (!next || next === ' ')) d += PAUSE_STOP;
  return d;
}

function makeClock(gsap, frames, speed0) {
  const live = new Set(); let speed = speed0; let ticking = false;
  const tick = () => {
    live.forEach((a) => { if (!a.parent || a.totalProgress() >= 1) live.delete(a); });   /* done, killed or overwritten */
    if (live.size) frames.count++; else { gsap.ticker.remove(tick); ticking = false; }
  };
  return {
    add(a) { a.timeScale(speed); live.add(a); if (!ticking) { ticking = true; gsap.ticker.add(tick); } return a; },
    setSpeed(s) { speed = s; live.forEach((a) => a.timeScale(s)); },
    running: () => [...live].some((a) => a.parent && a.isActive()),
    kill() { live.forEach((a) => a.kill()); live.clear(); gsap.ticker.remove(tick); ticking = false; },
  };
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const ui = build(stage, ctx);
  ui.wrap.style.setProperty('--tw-surface', surface(ctx.colors, ctx.mix));
  const clock = makeClock(gsap, ctx.frames, ctx.speed);
  const st = { typing: false, done: false, typed: 0, total: 0, replies: 0, prompt: '', thinking: false };
  let finish = null;                                   /* completes the reply in progress, if any */

  const setField = (t) => { if (ui.field.tagName === 'INPUT') ui.field.value = t; else ui.field.textContent = t; };
  const trim = () => { while (ui.thread.children.length > KEEP) ui.thread.firstElementChild.remove(); };
  const pop = (el) => { if (!ctx.reduced) clock.add(gsap.fromTo(el, { scale: 0.6, opacity: 0, y: 8 }, { scale: 1, opacity: 1, y: 0, duration: 0.45, ease: 'back.out(1.8)' })); };

  const addUser = (text) => {
    const el = document.createElement('div'); el.className = 'fxtw-user'; el.textContent = text;
    ui.thread.append(el); trim(); pop(el);
  };
  const makeBot = () => {
    const el = document.createElement('div'); el.className = 'fxtw-bot';
    el.innerHTML = `<span class="fxtw-av">${AV}</span><div><span class="fxtw-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="fxtw-txt" aria-hidden="true"></span><span class="fxtw-caret" aria-hidden="true" hidden></span><span class="fxtw-sr"></span></div>`;
    return { el, dots: el.querySelector('.fxtw-dots'), txt: el.querySelector('.fxtw-txt'), caret: el.querySelector('.fxtw-caret'), sr: el.querySelector('.fxtw-sr') };
  };
  const addBot = (bot) => { ui.thread.append(bot.el); trim(); pop(bot.el); return bot; };

  const complete = (bot, reply) => {
    finish = null;
    bot.dots.remove(); bot.txt.textContent = reply; bot.sr.textContent = reply;
    st.typing = false; st.thinking = false; st.done = true; st.typed = reply.length; st.replies++;
    if (ctx.reduced) { bot.caret.remove(); return; }
    bot.caret.hidden = false; bot.caret.classList.add('is-blink');
    bot.caret.addEventListener('animationend', () => bot.caret.remove(), { once: true });
  };

  /* thinking dots bounce, then the reply types out one character at a time */
  const typeReply = (tl, at, bot, reply) => {
    tl.call(() => { st.thinking = true; }, null, at);
    tl.fromTo(bot.dots.children, { y: 0 }, { y: -4, duration: 0.18, ease: 'power2.out', yoyo: true, repeat: 3, stagger: 0.1 }, at);
    let t = at + THINK;
    tl.call(() => { st.thinking = false; st.typing = true; bot.dots.remove(); bot.caret.hidden = false; }, null, t);
    for (let i = 1; i <= reply.length; i++) {
      tl.call(() => { bot.txt.textContent = reply.slice(0, i); st.typed = i; }, null, t);
      t += charDelay(reply[i - 1], reply[i]);
    }
    tl.call(() => complete(bot, reply), null, t);
  };

  const send = (prompt, reply, typed = false) => {
    if (finish) finish();
    clock.kill();
    Object.assign(st, { typing: false, done: false, typed: 0, total: reply.length, prompt, thinking: false });
    if (ctx.reduced) { addUser(prompt); complete(addBot(makeBot()), reply); setField(''); return; }
    const tl = gsap.timeline();
    const bot = makeBot();
    let t = 0;
    if (!typed) {                                     /* a chip types its prompt into the input first */
      for (let i = 1; i <= prompt.length; i++) { tl.call(() => setField(prompt.slice(0, i)), null, t); t += PROMPT_CHAR; }
      t += HOLD;
    }
    tl.call(() => { setField(''); addUser(prompt); finish = () => complete(bot, reply); }, null, t);
    tl.call(() => addBot(bot), null, t + 0.3);
    typeReply(tl, t + 0.3, bot, reply);
    clock.add(tl);
  };

  const sendChip = (key) => {
    const c = CHIPS.find((x) => x.key === key) || CHIPS[0];
    if (ui.chipBox) ui.chipBox.querySelectorAll('.fxtw-chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === key)));
    send(c.prompt, c.reply);
  };

  const onChip = (e) => { const b = e.target.closest('.fxtw-chip'); if (b) sendChip(b.dataset.key); };
  const onSubmit = (e) => {
    e.preventDefault();
    const v = ui.field.value.trim().slice(0, 120);
    if (v) send(v, FREE_REPLY, true);
  };
  if (ui.chipBox) ui.chipBox.addEventListener('click', onChip);
  if (ui.form) ui.form.addEventListener('submit', onSubmit);

  const replay = () => { finish = null; clock.kill(); ui.thread.replaceChildren(); st.replies = 0; sendChip(CHIPS[0].key); };
  replay();

  return {
    replay,
    setSpeed: (s) => clock.setSpeed(s),
    setColors: (c) => ui.wrap.style.setProperty('--tw-surface', surface(c, ctx.mix)),
    state: () => ({ ...st, running: clock.running(), messages: ui.thread.children.length,
      text: (ui.thread.querySelector('.fxtw-bot:last-child .fxtw-txt') || {}).textContent || '' }),
    destroy: () => {
      clock.kill();
      if (ui.chipBox) ui.chipBox.removeEventListener('click', onChip);
      if (ui.form) ui.form.removeEventListener('submit', onSubmit);
      ui.wrap.remove(); ui.style.remove(); stage.classList.remove('fx-mini', 'fx-reduced-tw');
    },
  };
}
