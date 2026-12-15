/* looks.html logic: the mixer (colours + fonts + hero, live, with the recipe to copy) and the ready-look cards.
 * Reads window.RK_THEMES (themes.js), RK_LOOKS and RK_TYPE_SETS (looks.js), and EFFECTS (fx/registry.js). */
import { mountFx } from './fx/core.js';
import { EFFECTS } from './fx/registry.js';

const THEMES = window.RK_THEMES || [];
const LOOKS = window.RK_LOOKS || [];
const TYPES = window.RK_TYPE_SETS || {};
const $ = (s, r = document) => r.querySelector(s);
const status = $('#lk-status');
const say = (t) => { status.textContent = t; };

const themeBy = Object.fromEntries(THEMES.map((t) => [t.name, t]));
const effectBy = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));

/* ---------------------------------------------------------------- fonts load once per set */
function loadType(name) {
  const set = TYPES[name];
  if (!set || document.querySelector(`link[data-type-set="${name}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = set.href;
  l.dataset.typeSet = name;
  document.head.appendChild(l);
}

/* ---------------------------------------------------------------- read the real colours a theme resolves to */
function readColours(el) {
  const cs = getComputedStyle(el);
  const v = (n) => cs.getPropertyValue(n).trim().toUpperCase();
  return { bg: v('--bg'), ink: v('--ink'), body: v('--ink-body'), brand: v('--brand'), onBrand: v('--on-brand'), spark: v('--spark'), surface: v('--surface') };
}

function recipe(themeName, typeName, heroId, colours) {
  const t = themeBy[themeName] || {};
  const ty = TYPES[typeName] || {};
  const fx = effectBy[heroId] || {};
  const from = t.from || {};
  return [
    `Look: ${t.label || themeName} + ${ty.label || typeName} fonts + ${fx.title || heroId}`,
    `Mood: ${t.mood || ''}${ty.mood ? `; type ${ty.mood}` : ''}`,
    '',
    'Colours',
    `  Background  ${colours.bg}  (${from.ground || ''})`,
    `  Button      ${colours.brand}  (${from.fill || ''}), label ${colours.onBrand}`,
    `  Accent      ${colours.spark}  (${from.accent || ''})`,
    `  Headings    ${colours.ink}`,
    `  Body text   ${colours.body}`,
    `  Cards       ${colours.surface}`,
    '',
    'Fonts',
    `  Headings    ${ty.display || ''}`,
    `  Text        ${ty.text || ''}`,
    `  Labels      ${ty.mono || ''}`,
    '',
    `Hero motion   ${fx.title || heroId} (fx/effects/${heroId}.js)`,
    '',
    'Code',
    `  <html data-palette="${themeName}" data-type="${typeName}">`,
    '  CSS: tokens.css, themes.css, type-sets.css; fonts: RK_TYPE_SETS in looks.js',
  ].join('\n');
}

async function copy(text, what) {
  try { await navigator.clipboard.writeText(text); say(`${what} copied.`); }
  catch (e) { say('Copy did not work here. Select the text and copy it.'); }
}

function siteNode() { return $('#lk-site').content.firstElementChild.cloneNode(true); }

/* ---------------------------------------------------------------- the mixer */
const pickTheme = $('#lk-pick-theme');
const pickType = $('#lk-pick-type');
const pickHero = $('#lk-pick-hero');
const stage = $('#lk-mix-stage');
const recipeEl = $('#lk-mix-recipe');
const openLink = $('#lk-mix-open');
let fxHandle = null;
let mixToken = 0;

function fill(select, items) {
  items.forEach(([value, label]) => { const o = document.createElement('option'); o.value = value; o.textContent = label; select.appendChild(o); });
}
fill(pickTheme, THEMES.map((t) => [t.name, `${t.label}${t.name === 'first-light' ? ' (the studio’s own)' : ''}`]));
fill(pickType, Object.entries(TYPES).map(([k, s]) => [k, `${s.label}: ${s.display} + ${s.text}`]));
fill(pickHero, EFFECTS.map((e) => [e.id, `${e.title} (${e.group})`]));

async function renderMix() {
  const token = ++mixToken;
  const theme = pickTheme.value;
  const type = pickType.value;
  const hero = pickHero.value;
  loadType(type);
  if (fxHandle) { try { fxHandle.destroy(); } catch (e) { /* already gone */ } fxHandle = null; }
  stage.replaceChildren();
  const wrap = document.createElement('div');
  wrap.className = 'lk-stage';
  wrap.dataset.palette = theme;
  wrap.dataset.type = type;
  const fxEl = document.createElement('div');
  fxEl.className = 'lk-stage-fx';
  fxEl.setAttribute('aria-hidden', 'true');
  const copyBox = document.createElement('div');
  copyBox.className = 'lk-stage-copy';
  const body = siteNode().querySelector('.lk-site-body');
  copyBox.append(...body.children);
  wrap.append(fxEl, copyBox);
  stage.appendChild(wrap);

  const colours = readColours(wrap);
  recipeEl.textContent = recipe(theme, type, hero, colours);
  openLink.href = `templates/landing.html?palette=${encodeURIComponent(theme)}&type=${encodeURIComponent(type)}`;
  try {
    const h = await mountFx(fxEl, hero, { colors: { bg: colours.bg, accent: colours.spark }, mini: true });
    if (token !== mixToken) { h.destroy(); return; }
    fxHandle = h;
  } catch (e) {
    if (token === mixToken) { fxEl.textContent = ''; say(`The ${hero} effect could not start here; the look itself is fine.`); }
  }
}

[pickTheme, pickType, pickHero].forEach((s) => s.addEventListener('change', renderMix));
$('#lk-shuffle').addEventListener('click', () => {
  const r = (n) => Math.floor(Math.random() * n);
  const themes = THEMES.filter((t) => t.name !== 'first-light');
  pickTheme.value = themes[r(themes.length)].name;
  const types = Object.keys(TYPES);
  pickType.value = types[r(types.length)];
  pickHero.value = EFFECTS[r(EFFECTS.length)].id;
  renderMix();
  say('New mix. Change any part, or copy it.');
});
$('#lk-mix-copy').addEventListener('click', () => copy(recipeEl.textContent, 'The look'));

/* start the mixer on the first ready look that is not the studio's own */
const first = LOOKS.find((l) => !l.studio) || {};
pickTheme.value = first.theme || THEMES[0]?.name;
pickType.value = first.type || 'signature';
pickHero.value = first.hero || EFFECTS[0]?.id;
renderMix();

/* ---------------------------------------------------------------- ready looks */
const grid = $('#lk-grid');
LOOKS.forEach((look) => {
  const t = themeBy[look.theme];
  const ty = TYPES[look.type];
  if (!t || !ty) return;
  loadType(look.type);
  const li = document.createElement('li');
  li.className = 'lk-card';
  li.dataset.tone = t.dark ? 'dark' : 'light';

  const prev = document.createElement('div');
  prev.className = 'lk-prev';
  prev.dataset.palette = look.theme;
  prev.dataset.type = look.type;
  prev.setAttribute('aria-hidden', 'true');
  const site = siteNode();
  site.querySelector('.lk-site-name').textContent = t.label;
  prev.appendChild(site);
  li.appendChild(prev);

  const meta = document.createElement('div');
  meta.className = 'lk-meta';
  li.appendChild(meta);
  grid.appendChild(li);

  const c = readColours(prev);
  const passed = t.checks ? t.checks.filter((k) => k.pass).length : 0;
  const total = t.checks ? t.checks.length : 0;
  const hex = (label, v) => `<span class="lk-hex"><i style="background:${v}"></i>${label} ${v}</span>`;
  meta.innerHTML = `
    <div class="lk-meta-top"><h3 class="lk-name"></h3><span class="lk-code"></span></div>
    <p class="lk-mood"></p>
    <dl class="lk-spec">
      <dt>Colours</dt><dd class="lk-hexes">${hex('bg', c.bg)}${hex('button', c.brand)}${hex('accent', c.spark)}${hex('text', c.ink)}</dd>
      <dt>Fonts</dt><dd class="lk-fonts"></dd>
      <dt>Hero</dt><dd class="lk-hero"></dd>
      <dt>Checks</dt><dd>${passed} of ${total} contrast checks pass</dd>
    </dl>
    <div class="lk-card-actions">
      <button class="ln-btn is-sm" type="button" data-act="copy">Copy this look</button>
      <button class="ln-btn is-ghost is-sm" type="button" data-act="mix">Mix from this</button>
    </div>`;
  /* names go in as text, never as markup */
  meta.querySelector('.lk-name').textContent = t.label;
  if (look.studio) { const tag = document.createElement('span'); tag.className = 'lk-tag'; tag.textContent = 'studio’s own'; meta.querySelector('.lk-name').appendChild(tag); }
  meta.querySelector('.lk-code').textContent = look.theme;
  meta.querySelector('.lk-mood').textContent = t.mood || '';
  meta.querySelector('.lk-fonts').textContent = `${ty.display} + ${ty.text} (${ty.label})`;
  meta.querySelector('.lk-hero').textContent = look.heroLabel || look.hero;

  meta.querySelector('[data-act="copy"]').addEventListener('click', () => copy(recipe(look.theme, look.type, look.hero, c), `${t.label}`));
  meta.querySelector('[data-act="mix"]').addEventListener('click', () => {
    pickTheme.value = look.theme; pickType.value = look.type; pickHero.value = look.hero;
    renderMix();
    $('#lk-mixer').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    say(`${t.label} is in the mixer. Change any part.`);
  });
});

/* filter */
document.querySelectorAll('.lk-filter button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.lk-filter button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  const f = b.dataset.f;
  grid.querySelectorAll('.lk-card').forEach((card) => { card.hidden = f !== 'all' && card.dataset.tone !== f; });
}));
