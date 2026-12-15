/* fx/effects/line-draw.js: a run route that draws itself across a street map, with a dot riding the tip, stats that count
 * up in step and an elevation chart that draws beside it (reel 1, #17: "Great for charts"). One GSAP timeline drives a
 * single progress value; the route and chart strokes are stroke-dashoffset, the dots ride getPointAtLength. */

const DRAW_MS = 3400;              /* the route draw at 1x */
const INTRO_MS = 600;              /* card arrival */
const MINI_REPEAT_DELAY = 1.4;     /* s between loops in a card preview */
const RUN = { km: 8.6, seconds: 41 * 60 + 12, paceSeconds: 4 * 60 + 47 };   /* sample numbers */
const PACE_WOBBLE = 0.09;          /* how far the running average pace swings before it settles */
const ELEVATION = [12, 14, 13, 17, 22, 27, 30, 28, 24, 26, 33, 41, 46, 44, 38, 31, 27, 25, 22, 19, 18, 20, 17, 14];
const CHART = { w: 300, h: 120, top: 14, bottom: 104 };

/* the map is drawn in a 400 x 300 frame; roads and water run far past it so any stage shape stays covered */
const ROUTE = 'M48 268 L88 225 L178 209 C196 180 172 160 160 130 C148 100 150 70 160 52 L330 52 L330 182 L270 193';
const RIVER = 'M212 -200 C208 -60 196 -10 205 20 C214 60 224 80 210 112 C196 146 160 168 172 214 C182 254 206 272 198 330 C192 380 200 440 196 520';
const ROADS_MINOR = [
  'M40 -200 V520', 'M95 -200 V180', 'M140 -200 V215', 'M255 -200 V520', 'M300 60 V520', 'M372 -200 V520', 'M-300 120 H195', 'M228 120 H700',
  'M-300 95 H140', 'M255 250 H700', 'M-300 160 H140', 'M95 236 V520', 'M150 214 V520',
];
const ROADS_MAJOR = ['M-300 292.5 L700 117.5', 'M-300 52 H700'];

const css = `
.fxld { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 2.4cqw; padding: 3.2cqmin; align-items: stretch; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
.fxld-card { position: relative; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 1.6cqmin; min-height: 0; padding: 2cqmin; border-radius: clamp(10px, 2cqmin, 22px); background: color-mix(in srgb, var(--fx-bg), var(--fx-ink) 5%); box-shadow: inset 0 0 0 1px var(--fx-line); }
.fxld-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 0 .4cqmin; }
.fxld-head b { font: 600 clamp(13px, 2.4cqmin, 22px)/1.1 'Bricolage Grotesque', system-ui, sans-serif; letter-spacing: -.01em; color: var(--fx-ink); }
.fxld-head span { font: 400 clamp(10px, 1.6cqmin, 14px)/1.2 'Geist Mono', ui-monospace, monospace; color: var(--fx-muted); }
.fxld-map { width: 100%; height: 100%; min-height: 0; display: block; border-radius: clamp(8px, 1.4cqmin, 16px); background: var(--fxld-ground); }
.fxld-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1.2cqmin; margin: 0; padding: 0 .4cqmin; }
.fxld-stats div { display: grid; gap: .5cqmin; min-width: 0; }
.fxld-stats dt { font: 400 clamp(9px, 1.5cqmin, 13px)/1.1 'Geist Mono', ui-monospace, monospace; color: var(--fx-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fxld-stats dd { margin: 0; font: 600 clamp(15px, 4.2cqmin, 40px)/1 'Geist Mono', ui-monospace, monospace; letter-spacing: -.04em; color: var(--fx-ink); font-variant-numeric: tabular-nums; white-space: nowrap; }
.fxld-stats small { margin-left: .15em; font-size: .42em; font-weight: 500; letter-spacing: 0; color: var(--fx-muted); }
.fxld-side { display: grid; align-content: center; min-height: 0; }
.fxld-chartcard { grid-template-rows: auto auto minmax(0, 1fr) auto; }
.fxld-big { font: 600 clamp(22px, 7cqmin, 64px)/1 'Geist Mono', ui-monospace, monospace; letter-spacing: -.05em; color: var(--fx-accent); font-variant-numeric: tabular-nums; padding: 0 .4cqmin; }
.fxld-big small { margin-left: .12em; font-size: .38em; color: var(--fx-muted); letter-spacing: 0; }
.fxld-chart { width: 100%; height: auto; max-height: 100%; display: block; overflow: visible; }
.fxld-axis { display: flex; justify-content: space-between; font: 400 clamp(9px, 1.4cqmin, 12px)/1 'Geist Mono', ui-monospace, monospace; color: var(--fx-muted); padding: 0 .4cqmin; }
.fxld-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.fxld { --fxld-ground: color-mix(in srgb, var(--fx-bg), var(--fx-ink) 8%); --fxld-road: color-mix(in srgb, var(--fx-bg), var(--fx-ink) 20%); --fxld-major: color-mix(in srgb, var(--fx-bg), var(--fx-ink) 28%); --fxld-water: color-mix(in srgb, var(--fx-bg), var(--fx-ink) 30%); --fxld-park: color-mix(in srgb, var(--fxld-ground), var(--fx-accent) 16%); --fxld-halo: var(--fxld-ground); }
[data-fx-tone="light"] .fxld { --fxld-ground: color-mix(in srgb, var(--fx-bg), var(--fx-ink) 6%); --fxld-road: color-mix(in srgb, var(--fx-bg), #fff 75%); --fxld-major: #fff; --fxld-water: color-mix(in srgb, var(--fx-bg), var(--fx-ink) 16%); }
.fxld-road { fill: none; stroke: var(--fxld-road); stroke-width: 5; stroke-linecap: round; }
.fxld-major { fill: none; stroke: var(--fxld-major); stroke-width: 9; stroke-linecap: round; }
.fxld-water { fill: none; stroke: var(--fxld-water); stroke-width: 11; stroke-linecap: round; }
.fxld-park { fill: var(--fxld-park); }
.fxld-lake { fill: var(--fxld-water); }
.fxld-label { font: 500 7.5px 'Geist Mono', ui-monospace, monospace; fill: var(--fx-muted); letter-spacing: .04em; }
.fxld-halo { fill: none; stroke: var(--fxld-halo); stroke-width: 10; stroke-linecap: round; stroke-linejoin: round; }
.fxld-route { fill: none; stroke: var(--fx-accent); stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
.fxld-start { fill: var(--fxld-ground); stroke: var(--fx-accent); stroke-width: 3; }
.fxld-tip { fill: var(--fx-accent); stroke: var(--fxld-ground); stroke-width: 2.5; }
.fxld-ping { fill: none; stroke: var(--fx-accent); stroke-width: 1.5; }
.fxld-grid { stroke: var(--fx-line); stroke-width: 1; }
.fxld-area { fill: var(--fx-accent); }
.fxld-line { fill: none; stroke: var(--fx-accent); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
@container (max-aspect-ratio: 1/1) {
  .fxld { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 2cqmin; }
  .fxld-chartcard { grid-template-rows: auto minmax(0, 1fr); }
  .fxld-chartcard .fxld-big, .fxld-chartcard .fxld-axis { display: none; }
  .fxld-chart { height: 15cqh; }
  .fxld-stats dd { font-size: clamp(14px, 5.2cqw, 30px); }
}
.fxld-mini { padding: 0; gap: 0; grid-template-columns: minmax(0, 1fr); }
.fxld-mini .fxld-card { border-radius: 0; box-shadow: none; padding: 6px; gap: 4px; grid-template-rows: minmax(0, 1fr) auto; }
.fxld-mini .fxld-head, .fxld-mini .fxld-side { display: none; }
.fxld-mini .fxld-stats dd { font-size: 15px; }
`;

/* ------------------------------------------------------------------ markup */
const mapSvg = () => `
<svg class="fxld-map" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
  <path class="fxld-park" d="M-300 236 L60 230 C96 232 116 252 116 280 L116 520 L-300 520 Z"/>
  <path class="fxld-park" d="M236 -200 H700 V84 H262 C246 84 236 74 236 60 Z"/>
  <ellipse class="fxld-lake" cx="306" cy="30" rx="34" ry="12"/>
  <path class="fxld-water" d="${RIVER}"/>
  ${ROADS_MINOR.map((d) => `<path class="fxld-road" d="${d}"/>`).join('')}
  ${ROADS_MAJOR.map((d) => `<path class="fxld-major" d="${d}"/>`).join('')}
  <text class="fxld-label" x="262" y="104">Willow Marsh</text>
  <text class="fxld-label" x="300" y="166" transform="rotate(-10 300 166)">Mill Road</text>
  <text class="fxld-label" x="214" y="150" transform="rotate(72 214 150)">The Cut</text>
  <text class="fxld-label" x="18" y="290">Hollow Fields</text>
  <path class="fxld-halo" d="${ROUTE}"/>
  <path class="fxld-route" d="${ROUTE}"/>
  <circle class="fxld-start" cx="48" cy="268" r="5"/>
  <circle class="fxld-ping" r="6"/>
  <circle class="fxld-tip" r="5.5"/>
</svg>`;

function chartPaths() {
  const max = Math.max(...ELEVATION) * 1.1; const n = ELEVATION.length - 1;
  const pts = ELEVATION.map((v, i) => [(i / n) * CHART.w, CHART.bottom - (v / max) * (CHART.bottom - CHART.top)]);
  let d = `M${pts[0][0]} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {           /* a smooth curve through the samples */
    const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; const mx = (x0 + x1) / 2;
    d += ` C${mx.toFixed(1)} ${y0.toFixed(1)} ${mx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return { line: d, area: `${d} L${CHART.w} ${CHART.bottom} L0 ${CHART.bottom} Z` };
}

const chartSvg = () => {
  const { line, area } = chartPaths();
  const grid = [0.25, 0.5, 0.75, 1].map((f) => { const y = CHART.top + (CHART.bottom - CHART.top) * f; return `<line class="fxld-grid" x1="0" x2="${CHART.w}" y1="${y}" y2="${y}"/>`; }).join('');
  return `
<svg class="fxld-chart" viewBox="0 0 ${CHART.w} ${CHART.h}" preserveAspectRatio="none" aria-hidden="true">
  <defs><clipPath id="fxld-clip"><rect class="fxld-cliprect" x="0" y="0" width="0" height="${CHART.h}"/></clipPath>
  <linearGradient id="fxld-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-opacity=".32" stop-color="currentColor"/><stop offset="1" stop-opacity="0" stop-color="currentColor"/></linearGradient></defs>
  ${grid}
  <path class="fxld-area" d="${area}" clip-path="url(#fxld-clip)" style="fill:url(#fxld-fade);color:var(--fx-accent)"/>
  <path class="fxld-line" d="${line}" vector-effect="non-scaling-stroke"/>
</svg>`;
};

const STAT_DEFS = [
  { key: 'dist', label: 'Distance', unit: 'km' },
  { key: 'time', label: 'Moving time', unit: '' },
  { key: 'pace', label: 'Avg pace', unit: '/km' },
  { key: 'climb', label: 'Climb', unit: 'm' },
];

function buildDom(stage, mini) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = `fxld${mini ? ' fxld-mini' : ''}`;
  wrap.innerHTML = `
  <section class="fxld-card" aria-label="Saturday run, a sample route on a map">
    <header class="fxld-head"><b>Saturday run (sample)</b><span>Riverside loop · 7:42 am</span></header>
    ${mapSvg()}
    <dl class="fxld-stats">${STAT_DEFS.map((s) => `<div><dt>${s.label}</dt><dd><span data-k="${s.key}" aria-hidden="true">0</span><small>${s.unit}</small></dd></div>`).join('')}</dl>
    <p class="fxld-sr">Sample run: ${RUN.km} km in 41 minutes 12 seconds, average pace 4:47 per km, 38 m climb.</p>
  </section>
  <div class="fxld-side"><section class="fxld-card fxld-chartcard" aria-label="Elevation chart for the sample run">
    <header class="fxld-head"><b>Elevation</b><span>sample</span></header>
    <div class="fxld-big"><span data-k="climb2" aria-hidden="true">0</span><small>m climbed</small></div>
    ${chartSvg()}
    <div class="fxld-axis"><span>0 km</span><span>${RUN.km} km</span></div>
  </section></div>`;
  stage.append(style, wrap);
  return { style, wrap };
}

/* ------------------------------------------------------------------ numbers */
const clock = (s) => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const climbAt = (p) => {                                     /* cumulative climb from the elevation samples */
  const n = ELEVATION.length - 1; const pos = p * n; let up = 0;
  for (let i = 1; i <= Math.ceil(pos); i++) { const d = ELEVATION[i] - ELEVATION[i - 1]; const f = Math.min(1, pos - (i - 1)); if (d > 0) up += d * f; }
  return up;
};
const TOTAL_CLIMB = climbAt(1);
const statText = (p) => {
  const pace = RUN.paceSeconds * (1 + PACE_WOBBLE * Math.sin(p * Math.PI * 3) * (1 - p));
  const climb = Math.round((climbAt(p) / TOTAL_CLIMB) * 38);
  return { dist: (RUN.km * p).toFixed(1), time: clock(RUN.seconds * p), pace: p < 0.03 ? '-:--' : clock(pace), climb: String(climb), climb2: String(climb) };
};

/* ------------------------------------------------------------------ drawing one progress value */
function makeRenderer(wrap) {
  const q = (s) => wrap.querySelector(s);
  const route = q('.fxld-route'); const halo = q('.fxld-halo'); const tip = q('.fxld-tip'); const ping = q('.fxld-ping');
  const line = q('.fxld-line'); const clip = q('.fxld-cliprect');
  const rLen = route.getTotalLength(); const cLen = line.getTotalLength();
  [route, halo].forEach((el) => { el.style.strokeDasharray = `${rLen} ${rLen}`; });
  line.style.strokeDasharray = `${cLen} ${cLen}`;
  const nums = Object.fromEntries([...wrap.querySelectorAll('[data-k]')].map((el) => [el.dataset.k, el]));
  return (p, ping01 = 0) => {
    route.style.strokeDashoffset = halo.style.strokeDashoffset = String(rLen * (1 - p));
    line.style.strokeDashoffset = String(cLen * (1 - p));
    clip.setAttribute('width', String(CHART.w * p));
    const pt = route.getPointAtLength(rLen * p);
    tip.setAttribute('cx', pt.x); tip.setAttribute('cy', pt.y);
    ping.setAttribute('cx', pt.x); ping.setAttribute('cy', pt.y);
    ping.setAttribute('r', String(6 + ping01 * 10)); ping.style.opacity = String(p > 0 && p < 1 ? 0.6 * (1 - ping01) : 0);
    tip.style.opacity = p > 0 ? '1' : '0';
    const t = statText(p);
    Object.entries(nums).forEach(([k, el]) => { el.textContent = t[k]; });
  };
}

function buildTimeline(gsap, wrap, render, ctx, st) {
  const proxy = { p: 0, ping: 0 };
  const cards = wrap.querySelectorAll('.fxld-card');
  const tl = gsap.timeline({
    paused: true,
    repeat: ctx.mini ? -1 : 0, repeatDelay: MINI_REPEAT_DELAY,
    onUpdate: () => { ctx.frames.count++; render(proxy.p, proxy.ping); st.progress = proxy.p; },
    onComplete: () => { st.done = true; },
  });
  tl.fromTo(cards, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: INTRO_MS / 1000, ease: 'power3.out', stagger: 0.1 }, 0);
  tl.fromTo(proxy, { p: 0 }, { p: 1, duration: DRAW_MS / 1000, ease: 'power1.inOut' }, INTRO_MS / 1000 * 0.6);
  tl.fromTo(proxy, { ping: 0 }, { ping: 1, duration: 0.9, ease: 'power2.out', repeat: Math.ceil(DRAW_MS / 900) }, INTRO_MS / 1000 * 0.6);
  return tl;
}

export async function mount(stage, ctx) {
  const { style, wrap } = buildDom(stage, ctx.mini);
  const render = makeRenderer(wrap);
  const st = { progress: 0, done: false };
  if (ctx.reduced) { render(1); st.progress = 1; st.done = true; }
  else render(0);
  let gsap = null; let tl = null;
  if (!ctx.reduced) {
    try {
      gsap = await ctx.need('gsap');
      tl = buildTimeline(gsap, wrap, render, ctx, st);
      tl.timeScale(ctx.speed).play(0);
    } catch { render(1); st.progress = 1; st.done = true; }   /* no GSAP: show the finished route */
  }
  const replay = () => {
    st.done = false;
    if (!tl) { render(1); st.done = true; return; }
    tl.restart();
  };
  return {
    replay,
    setSpeed: (s) => { if (tl) tl.timeScale(s); },
    setColors: () => {},                   /* every tone is a --fx-* variable or a color-mix of them */
    state: () => ({ progress: Math.round(st.progress * 1000) / 1000, done: st.done, running: !!(tl && tl.isActive()), stats: statText(st.progress) }),
    destroy: () => { if (tl) tl.kill(); style.remove(); wrap.remove(); },
  };
}
