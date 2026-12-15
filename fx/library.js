/* fx/library.js: the motion library page. Builds the filter chips and the grid from fx/registry.js,
 * opens one effect on a full stage with replay, speed, motion off, colours and copyable code.
 * Deep link: motion-library.html?fx=<id> opens that effect. window.FXL is read by the tests. */
import { EFFECTS, GROUPS } from './registry.js';
import { mountFx } from './core.js';

const $ = (s, r = document) => r.querySelector(s);
/* Rishi's whole colour collection, read from palette.js (the same file the brand book draws).
 * No colour is tied to a job here: any of them can be the background or the accent. */
function collection() {
  const P = window.RK_PALETTE;
  if (!P) return [{ title: 'Your nine', colors: [{ name: 'night', hex: '#020921' }, { name: 'spark', hex: '#FF7A45' }] }];
  const soft = P.soft[0];
  return [
    { title: 'Your nine', colors: P.dark.map((c) => ({ name: c.name, hex: c.hex })) },
    { title: 'Soft', colors: Object.entries(soft.ramp).map(([step, hex]) => ({ name: `soft ${step}`, hex })) },
    { title: 'Accents', colors: [...P.accent.map((c) => ({ name: c.name, hex: c.hex })), { name: 'white', hex: '#FFFFFF' }] },
  ];
}
const COLLECTION = collection();
const DEFAULT_COLORS = { bg: '#020921', accent: '#FF7A45' };
const SPEEDS = [0.25, 0.5, 1];
const HOVER_DELAY = 280;                      /* ms on a card before its live preview starts */
const reducedPref = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

const state = { colors: { ...DEFAULT_COLORS }, target: 'bg', speed: 1, reduced: reducedPref.matches, current: null, id: null, opener: null, token: 0 };
window.FXL = { state, effects: EFFECTS, open: (id) => open(id), close: () => close() };

/* ------------------------------------------------------------------ grid */
function renderFilters(root) {
  const counts = Object.fromEntries(GROUPS.map((g) => [g, EFFECTS.filter((e) => e.group === g).length]));
  const items = [['All', EFFECTS.length], ...GROUPS.map((g) => [g, counts[g]])];
  root.innerHTML = items.map(([g, n], i) => `<li><button type="button" data-group="${g}" aria-pressed="${i === 0}">${g}<small>${n}</small></button></li>`).join('');
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    root.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const g = b.dataset.group;
    document.querySelectorAll('.fxl-grid > li').forEach((li) => { li.hidden = g !== 'All' && li.dataset.group !== g; });
  });
}

function renderGrid(root) {
  root.innerHTML = EFFECTS.map((e, i) => `
    <li data-group="${e.group}">
      <button class="fxl-card" type="button" data-fx-open="${e.id}" aria-label="${e.title}. ${e.use}. Open the demo">
        <span class="fxl-prev" aria-hidden="true">
          <span class="fxl-fallback">${e.title}</span>
          <img src="fx/posters/${e.id}.webp" alt="" width="640" height="400" loading="lazy" decoding="async" onerror="this.remove()">
        </span>
        <span class="fxl-meta">
          <b>${e.title}</b>
          <span>${e.use}</span>
          <span class="fxl-tags"><span class="fxl-tag">${e.group}</span><span class="fxl-tag">${e.tech}</span><span class="fxl-n">${String(i + 1).padStart(2, '0')}</span></span>
        </span>
      </button>
    </li>`).join('');
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-fx-open]'); if (b) { state.opener = b; open(b.dataset.fxOpen); } });
  wirePreviews(root);
}

/* a live preview while a fine pointer rests on a card; 3D effects keep their poster */
function wirePreviews(root) {
  if (!finePointer.matches || state.reduced) return;
  root.querySelectorAll('.fxl-card').forEach((card) => {
    const fx = EFFECTS.find((x) => x.id === card.dataset.fxOpen);
    if (!fx || fx.group === '3D') return;
    let timer = 0; let live = null; let gone = false;
    const box = card.querySelector('.fxl-prev');
    card.addEventListener('pointerenter', () => {
      gone = false;
      timer = setTimeout(async () => {
        const host = document.createElement('div'); box.append(host);
        try {
          const h = await mountFx(host, fx.id, { colors: state.colors, mini: true, reduced: false });
          if (gone) { h.destroy(); host.remove(); return; }
          live = { h, host }; box.classList.add('is-live');
        } catch { host.remove(); }
      }, HOVER_DELAY);
    });
    card.addEventListener('pointerleave', () => {
      gone = true; clearTimeout(timer); box.classList.remove('is-live');
      if (live) { const { h, host } = live; live = null; setTimeout(() => { h.destroy(); host.remove(); }, 200); }
    });
  });
}

/* ------------------------------------------------------------------ the dialog */
const dlg = () => $('#fxl-dialog');
const stageEl = () => $('#fxl-stage');

function snippet(id) {
  const c = state.colors;
  return `<div id="hero" style="height:80vh"></div>\n<script type="module">\n  import { mountFx } from './fx/core.js';\n  mountFx(document.querySelector('#hero'), '${id}', {\n    colors: { bg: '${c.bg}', accent: '${c.accent}' },\n  });\n</script>`;
}

async function mountCurrent() {
  const token = ++state.token;
  const old = state.current; state.current = null;
  if (old) old.destroy();
  const holder = stageEl();
  holder.replaceChildren();
  const host = document.createElement('div');
  host.className = 'fxl-stage-host'; host.style.cssText = 'position:absolute;inset:0';
  holder.append(host);
  $('#fxl-status').textContent = '';
  try {
    const h = await mountFx(host, state.id, { colors: state.colors, speed: state.speed, reduced: state.reduced });
    if (token !== state.token) { h.destroy(); return; }
    state.current = h; window.FXL.current = h;
  } catch (err) {
    if (token !== state.token) return;
    $('#fxl-status').textContent = `This effect could not start: ${err.message}`;
  }
}

function open(id) {
  const fx = EFFECTS.find((e) => e.id === id); if (!fx) return;
  state.id = id;
  const d = dlg();
  $('#fxl-d-title').textContent = fx.title;
  $('#fxl-d-sub').textContent = `${fx.group} · ${fx.tech} · from ${fx.src}`;
  $('#fxl-use').textContent = fx.use;
  $('#fxl-try').textContent = fx.try;
  $('#fxl-src').textContent = fx.src;
  $('#fxl-file').textContent = `fx/effects/${fx.id}.js`;
  $('#fxl-snippet').textContent = snippet(id);
  if (!d.open) d.showModal();
  const url = new URL(location.href); url.searchParams.set('fx', id); history.replaceState(null, '', url);
  mountCurrent();
}

function close() {
  const d = dlg();
  state.token++;
  if (state.current) { state.current.destroy(); state.current = null; }
  stageEl().replaceChildren();
  if (d.open) d.close();
}

/* Pick which colour you are changing (Background or Accent), then tap any colour in the collection. */
function initColors() {
  const rail = $('#fxl-swatches'), target = $('#fxl-target'), any = $('#fxl-any');
  rail.innerHTML = COLLECTION.map((g) => `<div class="fxl-group"><span>${g.title}</span><div>${g.colors.map((c) =>
    `<button class="fxl-sw" type="button" data-hex="${c.hex}" title="${c.name} ${c.hex}" aria-label="${c.name} ${c.hex}" style="--a:${c.hex}"><i></i></button>`).join('')}</div></div>`).join('');

  const sync = () => {
    const now = state.colors[state.target].toUpperCase();
    rail.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hex.toUpperCase() === now)));
    target.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === state.target)));
    $('#fxl-chip-bg').style.background = state.colors.bg;
    $('#fxl-chip-accent').style.background = state.colors.accent;
    any.value = now.toLowerCase();
  };
  const apply = (hex) => {
    state.colors = { ...state.colors, [state.target]: hex.toUpperCase() };
    if (state.current) state.current.setColors(state.colors);
    $('#fxl-snippet').textContent = snippet(state.id);
    sync();
  };
  rail.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) apply(b.dataset.hex); });
  target.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.target = b.dataset.t; sync(); } });
  any.addEventListener('input', () => apply(any.value));
  sync();
}

function wireDialog() {
  const d = dlg();
  d.addEventListener('close', () => {
    state.token++;
    if (state.current) { state.current.destroy(); state.current = null; }
    stageEl().replaceChildren();
    const url = new URL(location.href); url.searchParams.delete('fx'); history.replaceState(null, '', url);
    if (state.opener) state.opener.focus();
  });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  $('#fxl-close').addEventListener('click', () => d.close());
  $('#fxl-replay').addEventListener('click', () => state.current && state.current.replay());

  const speeds = $('#fxl-speed');
  speeds.innerHTML = SPEEDS.map((s) => `<button type="button" data-speed="${s}" aria-pressed="${s === state.speed}">${s}x</button>`).join('');
  speeds.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.speed = Number(b.dataset.speed);
    speeds.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (state.current) state.current.setSpeed(state.speed);
  });

  const motion = $('#fxl-motion');
  motion.setAttribute('aria-pressed', String(state.reduced));
  motion.addEventListener('click', () => {
    state.reduced = !state.reduced;
    motion.setAttribute('aria-pressed', String(state.reduced));
    motion.querySelector('span').textContent = state.reduced ? 'Motion is off' : 'Motion off';
    mountCurrent();
  });

  initColors();

  $('#fxl-copy').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText($('#fxl-snippet').textContent); b.textContent = 'Copied'; }
    catch { b.textContent = 'Select and copy'; }
    setTimeout(() => { b.textContent = 'Copy'; }, 1600);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  renderFilters($('#fxl-filters'));
  renderGrid($('#fxl-grid'));
  wireDialog();
  const id = new URL(location.href).searchParams.get('fx');
  if (id && EFFECTS.some((e) => e.id === id)) open(id);
});
