/* fx/effects/zoom-through.js: a tunnel of website tiles the camera flies through, landing on a title card (reel 1, #1: "Great for intros").
 * Technique: real CSS 3D. Each tile is a plane on the inside wall of a cylinder (rotateZ around the axis, pushed out by the radius,
 * folded flat with rotateX(90deg)) and the "camera" is a translateZ on the world, tweened by GSAP with an accelerate-then-settle ease. */

const PREVIEWS = ['landing', 'dashboard', 'portfolio', 'case-study', 'deck', 'newsletter', 'story', 'posts', 'imagery',
  'components', 'card', 'letterhead', 'photos', 'slides', 'voice', '404'];
const FULL = { rings: 22, segs: 12 };
const MINI = { rings: 12, segs: 10 };
const FLY = 3.2;                 /* s at 1x: the flight */
const TWIST = 40;                /* deg the tunnel turns during the flight */
const LAND = 0.9;                /* s: the title settles */
const TILE_GAP = 0.965;          /* scale per tile, leaves a thin seam like the reel */
const DEPTH_RATIO = 0.6;         /* ring depth as a share of tile width (screenshots are landscape) */
const PERSPECTIVE = 0.62;        /* perspective as a share of the radius: lower is a deeper, faster tunnel */
const COLOUR_EVERY = 3;          /* every third tile is a plain colour */

const css = `
.fxzt-view { position: absolute; inset: 0; overflow: hidden; perspective: var(--fxzt-p); perspective-origin: 50% 50%; background: var(--fx-ink); }
.fxzt-world, .fxzt-twist { position: absolute; left: 50%; top: 50%; width: 0; height: 0; transform-style: preserve-3d; }
.fxzt-world { transform: translateZ(calc(var(--fxzt-len) * var(--fxzt-cam, 0))); }
.fxzt-twist { transform: rotateZ(calc(var(--fxzt-turn, 0) * 1deg)); }
.fxzt-tile { position: absolute; left: calc(var(--fxzt-tw) / -2); top: calc(var(--fxzt-gap) / -2); width: var(--fxzt-tw); height: var(--fxzt-gap);
  background: var(--c, var(--fx-soft)) center / cover no-repeat; backface-visibility: visible;
  transform: rotateZ(var(--a)) translateY(calc(var(--fxzt-r) * -1)) translateZ(calc(var(--fxzt-gap) * var(--i) * -1)) rotateX(90deg) scale(-${TILE_GAP}, ${TILE_GAP}); }
.fxzt-card { position: absolute; left: calc(var(--fxzt-w) / -2); top: calc(var(--fxzt-h) / -2); width: var(--fxzt-w); height: var(--fxzt-h);
  transform: translateZ(calc(var(--fxzt-len) * -1)); background: var(--fx-accent); color: var(--fx-on-accent);
  display: grid; place-content: center; text-align: center; gap: 2cqh; padding: 6cqw; container-type: size; }
.fxzt-title { margin: 0; font: 600 clamp(30px, 15cqw, 190px)/.9 var(--font-display, 'Bricolage Grotesque', system-ui, sans-serif); letter-spacing: -.045em; }
.fxzt-sub { margin: 0; font: 500 clamp(11px, 2.2cqw, 20px)/1.3 var(--font-mono, 'Geist Mono', ui-monospace, monospace); letter-spacing: .08em; text-transform: uppercase; opacity: .78; }
@container (max-aspect-ratio: 1/1) { .fxzt-title { font-size: clamp(30px, 19cqw, 140px); } }
`;

/* tiles: a deterministic mix of screenshots and palette tiles */
function tileFill(i, base) {
  if (i % COLOUR_EVERY === 1) {
    const tones = ['var(--fx-bg)', 'var(--fx-accent)', 'var(--fx-soft)', 'var(--fx-muted)', 'var(--fx-line)'];
    return tones[(i * 7) % tones.length];
  }
  return `url("${base}templates/previews/${PREVIEWS[(i * 5) % PREVIEWS.length]}.webp")`;
}

function buildTiles(twist, base, { rings, segs }) {
  const frag = document.createDocumentFragment();
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const t = document.createElement('div');
      const n = r * segs + s;
      t.className = 'fxzt-tile';
      t.style.setProperty('--a', `${(s + (r % 2) * 0.5) * (360 / segs)}deg`);   /* offset alternate rings: brickwork */
      t.style.setProperty('--i', String(r + 0.5));
      t.style.setProperty('--c', tileFill(n + r, base));
      frag.append(t);
    }
  }
  twist.append(frag);
}

/* geometry in px from the stage size: the radius covers the corners, so the tunnel always fills the frame */
function layout(view, stage, { rings, segs }) {
  const w = stage.clientWidth || 1; const h = stage.clientHeight || 1;
  const r = Math.hypot(w, h) / 2 * 1.02;
  const tw = (2 * Math.PI * r) / segs * 1.01;
  const gap = tw * DEPTH_RATIO;
  const set = (k, v) => view.style.setProperty(k, `${v}px`);
  set('--fxzt-w', w); set('--fxzt-h', h); set('--fxzt-r', r); set('--fxzt-tw', tw); set('--fxzt-gap', gap);
  set('--fxzt-len', gap * rings); set('--fxzt-p', r * PERSPECTIVE);
}

function buildDom(stage, ctx, dims) {
  const style = document.createElement('style'); style.textContent = css;
  const view = document.createElement('div'); view.className = 'fxzt-view';
  view.innerHTML = `<div class="fxzt-world"><div class="fxzt-twist"></div>
    <div class="fxzt-card" role="img" aria-label="Welcome in"><p class="fxzt-sub">Studio intro (sample)</p><h2 class="fxzt-title">Welcome in</h2></div></div>`;
  stage.append(style, view);
  const world = view.querySelector('.fxzt-world');
  const twist = view.querySelector('.fxzt-twist');
  buildTiles(twist, ctx.base, dims);
  layout(view, stage, dims);
  return { style, view, world, twist, card: view.querySelector('.fxzt-card'), words: view.querySelectorAll('.fxzt-title, .fxzt-sub') };
}

export async function mount(stage, ctx) {
  const gsap = await ctx.need('gsap');
  const dims = ctx.mini ? MINI : FULL;
  const el = buildDom(stage, ctx, dims);
  const ro = new ResizeObserver(() => layout(el.view, stage, dims)); ro.observe(stage);
  const cam = { p: 0, turn: 0 };
  let done = false; let tl = null; let speed = ctx.speed;

  const apply = () => { el.world.style.setProperty('--fxzt-cam', cam.p.toFixed(5)); el.twist.style.setProperty('--fxzt-turn', cam.turn.toFixed(3)); };
  const finish = () => { cam.p = 1; cam.turn = TWIST; apply(); gsap.set(el.words, { opacity: 1, y: 0 }); done = true; };

  const play = () => {
    if (tl) tl.kill();
    done = false;
    if (ctx.reduced) { finish(); return; }
    cam.p = 0; cam.turn = 0; apply();
    gsap.set(el.words, { opacity: 0, y: 24 });
    tl = gsap.timeline({ onUpdate: () => { ctx.frames.count++; }, onComplete: () => { done = true; },
      repeat: ctx.mini ? -1 : 0, repeatDelay: 1.4 });
    tl.to(cam, { p: 1, turn: TWIST, duration: FLY, ease: 'power3.inOut', onUpdate: apply }, 0)
      .to(el.words, { opacity: 1, y: 0, duration: LAND, ease: 'power3.out', stagger: 0.08 }, FLY * 0.55);
    tl.timeScale(speed);
  };
  play();

  return {
    replay: play,
    setSpeed: (s) => { speed = s; if (tl) tl.timeScale(s); },
    setColors: () => {},
    state: () => ({ progress: tl ? +tl.progress().toFixed(3) : 1, camera: +cam.p.toFixed(3), twist: +cam.turn.toFixed(1),
      done, running: !!(tl && tl.isActive()), tiles: el.twist.children.length }),
    destroy: () => { if (tl) tl.kill(); ro.disconnect(); gsap.killTweensOf(el.words); el.style.remove(); el.view.remove(); },
  };
}
