/* fx/effects/count-up.js: a stat that counts up from zero with an ease-out, then rests (reel 1, #4: "Great for stats").
 * The reference effect for the library contract: mount(stage, ctx) -> { replay, setSpeed, setColors, destroy, state }. */

const DURATION = 1800;            /* ms at 1x */
const STATS = [
  { to: 689, unit: 'M', label: 'public and open source repositories (sample)' },
  { to: 48.2, unit: '%', label: 'more sign-ups in the first month (sample)', decimals: 1 },
  { to: 12400, unit: '', label: 'people reached this week (sample)', group: true },
];
const easeOut = (t) => 1 - (1 - t) ** 4;   /* fast start, long settle */

const css = `
.fxc-wrap { position: absolute; inset: 0; display: grid; place-content: center; gap: 4cqh; padding: 8cqw; }
.fxc-row { display: grid; gap: .6cqh; }
.fxc-num { font: 600 clamp(28px, 21cqw, 160px)/.95 'Geist Mono', ui-monospace, monospace; letter-spacing: -.04em; color: var(--fx-accent); font-variant-numeric: tabular-nums; }
.fxc-label { font: 400 clamp(12px, 2.6cqw, 22px)/1.35 'Geist Mono', ui-monospace, monospace; color: var(--fx-muted); max-width: 30ch; }
.fxc-row + .fxc-row { display: none; }
@container (min-aspect-ratio: 1/1) { .fxc-wrap { grid-template-columns: repeat(3, auto); gap: 6cqw; align-items: end; } .fxc-row + .fxc-row { display: grid; } .fxc-num { font-size: clamp(24px, 8cqw, 120px); } }
.fx-mini .fxc-row + .fxc-row { display: none; } .fx-mini .fxc-wrap { grid-template-columns: 1fr; } .fx-mini .fxc-num { font-size: 22cqw; }
`;

const format = (v, s) => {
  const n = s.decimals ? v.toFixed(s.decimals) : Math.round(v);
  return (s.group ? Number(n).toLocaleString('en-US') : n) + s.unit;
};

export function mount(stage, ctx) {
  const style = document.createElement('style'); style.textContent = css;
  const wrap = document.createElement('div'); wrap.className = 'fxc-wrap';
  if (ctx.mini) stage.classList.add('fx-mini');
  wrap.innerHTML = STATS.map((s) => `<div class="fxc-row"><span class="fxc-num" aria-hidden="true">${format(0, s)}</span><span class="fxc-label">${s.label}</span><span class="fxc-sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">${format(s.to, s)}</span></div>`).join('');
  stage.append(style, wrap);
  const nums = [...wrap.querySelectorAll('.fxc-num')];

  let speed = ctx.speed; let raf = 0; let t0 = 0; let done = false;
  const draw = (p) => nums.forEach((el, i) => { el.textContent = format(STATS[i].to * easeOut(p), STATS[i]); });
  const tick = (now) => {
    ctx.frames.count++;
    const p = Math.min(1, (now - t0) / (DURATION / speed));
    draw(p);
    if (p < 1) raf = requestAnimationFrame(tick); else { raf = 0; done = true; }
  };
  const play = () => {
    cancelAnimationFrame(raf); done = false;
    if (ctx.reduced) { draw(1); done = true; return; }
    draw(0); t0 = performance.now(); raf = requestAnimationFrame(tick);
  };
  play();

  return {
    replay: play,
    setSpeed: (s) => {                     /* keep the current progress so the number never jumps */
      const now = performance.now(); const p = raf ? Math.min(1, (now - t0) / (DURATION / speed)) : 1;
      speed = s; t0 = now - p * (DURATION / speed);
    },
    setColors: () => {},                   /* colours come from the --fx-* variables, so nothing to redraw */
    state: () => ({ done, running: raf !== 0, values: nums.map((n) => n.textContent) }),
    destroy: () => { cancelAnimationFrame(raf); style.remove(); wrap.remove(); stage.classList.remove('fx-mini'); },
  };
}
