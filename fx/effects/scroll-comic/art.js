/* fx/effects/scroll-comic/art.js: the five hand-inked panels of the scroll-driven comic, drawn as SVG line art.
 * Every panel uses a 400 x 260 viewBox. Elements carry one of three roles the reveal animates:
 *   data-draw  an ink line that strokes on (pathLength 1, dashed),
 *   data-hatch a group of hatching that fades in after the lines,
 *   data-fill  a flat fill (ink, paper, tone or the accent spot) that fades in last.
 * Ink is --fx-ink, paper is a bg tone, the tone is a quiet neutral and the accent is the one spot colour. */

const VIEW = '0 0 400 260';

/* a tiny seeded random, so every panel draws the same hatching each time */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (v) => Math.round(v * 10) / 10;
const draw = (d, w = '') => `<path data-draw pathLength="1" d="${d}"${w ? ` style="stroke-width:${w}"` : ''}/>`;
const fill = (d, cls) => `<path data-fill class="${cls}" d="${d}"/>`;
const shape = (d, cls, w) => fill(d, cls) + draw(d, w);
const hatch = (segs, clip) => `<path data-hatch class="fxsc-h" d="${segs.map(([a, b, c, e]) => `M${r1(a)} ${r1(b)}L${r1(c)} ${r1(e)}`).join('')}"${clip ? ` clip-path="url(#${clip})"` : ''}/>`;
const dots = (pts, cls) => `<g data-fill class="${cls}">${pts.map(([x, y, r]) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}"/>`).join('')}</g>`;

/* a cumulus edge from x0 to x1 along y: lumps of mixed size; up = 1 bulges up, -1 hangs down */
function cumulus(x0, x1, y, rand, [rMin, rMax], jitter, up = 1) {
  let d = `M${x0} ${y}`;
  let x = x0;
  const valleys = [];
  while (x < x1) {
    const big = rand() < 0.25;
    const r = (big ? rMax : rMin + rand() * (rMax - rMin) * 0.6);
    const ny = y + (rand() - 0.5) * jitter;
    d += ` A${r1(r)} ${r1(r * (0.8 + rand() * 0.3))} 0 0 ${up > 0 ? 1 : 0} ${r1(x + 2 * r)} ${r1(ny)}`;
    x += 2 * r;
    valleys.push([x, ny]);
  }
  return { d, valleys };
}

/* short inked strokes in the valleys between cloud lumps, the way an inker shades a cloud */
const cloudShade = (valleys, up = 1) => valleys.flatMap(([vx, vy]) => [0, 1, 2, 3].map((k) => [vx - 2 - k * 2.6, vy + up * (1 + k * 0.6), vx - 6 - k * 2.6, vy + up * (7 + k)]));

/* parallel hatch lines across a box at an angle (degrees from horizontal, 90 = vertical) */
function boxHatch(x, y, w, h, gap, angle = 60) {
  const segs = [];
  if (angle === 90) { for (let s = gap / 2; s < w; s += gap) segs.push([x + s, y + h, x + s, y]); return segs; }
  const t = Math.tan((angle * Math.PI) / 180);
  for (let s = -h / t; s < w; s += gap) segs.push([x + s, y + h, x + s + h / t, y]);
  return segs;
}

const disc = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 1 ${2 * r} 0 a${r} ${r} 0 1 1 ${-2 * r} 0 Z`;

/* the hooded traveller, about 100 units tall; (x, y) is the feet, s the scale, dir 1 faces left, -1 faces right */
function traveller(x, y, s, dir, clip) {
  const p = (px, py) => `${r1(x + px * s * dir)} ${r1(y + py * s)}`;
  const cloak = `M${p(6, -101)} C${p(14, -102)} ${p(21, -96)} ${p(22, -88)} C${p(23, -82)} ${p(24, -78)} ${p(28, -74)} C${p(32, -70)} ${p(33, -62)} ${p(33, -54)} C${p(34, -36)} ${p(38, -18)} ${p(44, -6)} C${p(52, -2)} ${p(68, 0)} ${p(86, 2)} L${p(60, 4)} C${p(40, 4)} ${p(20, 3)} ${p(4, 3)} L${p(-12, 2)} C${p(-14, -10)} ${p(-14, -26)} ${p(-12, -40)} C${p(-11, -52)} ${p(-12, -62)} ${p(-8, -70)} C${p(-7, -74)} ${p(-9, -78)} ${p(-10, -82)} C${p(-9, -90)} ${p(-3, -99)} ${p(6, -101)} Z`;
  const face = `M${p(-9, -82)} C${p(-6, -87)} ${p(-1, -89)} ${p(2, -86)} C${p(2, -80)} ${p(0, -75)} ${p(-6, -72)} C${p(-7, -75)} ${p(-8, -78)} ${p(-9, -82)} Z`;
  const lines = [
    `M${p(16, -76)} C${p(8, -66)} ${p(-2, -56)} ${p(-9, -48)}`, `M${p(-9, -48)} C${p(-12, -46)} ${p(-13, -50)} ${p(-10, -52)}`,
    `M${p(3, -64)} C${p(0, -42)} ${p(-3, -20)} ${p(-4, 2)}`, `M${p(12, -62)} C${p(12, -40)} ${p(12, -18)} ${p(14, 3)}`,
    `M${p(22, -66)} C${p(24, -44)} ${p(27, -22)} ${p(32, 0)}`, `M${p(38, -14)} C${p(48, -6)} ${p(60, -2)} ${p(72, 1)}`,
    `M${p(8, -96)} C${p(12, -90)} ${p(14, -84)} ${p(15, -76)}`,
  ];
  const tl = (a, b) => [x + a * s * dir, y + b * s];
  const shade = [];
  for (let k = 0; k < 16; k += 1) { const [ax, ay] = tl(14 + k * 2.4, -86 + k * 1.5); const [bx, by] = tl(10 + k * 2.4, 4); shade.push([ax, ay, bx, by]); }
  const defs = clip ? `<defs><clipPath id="${clip}"><path d="${cloak}"/></clipPath></defs>` : '';
  return defs + fill(cloak, 'fxsc-tone') + (clip ? hatch(shade, clip) : '') + fill(face, 'fxsc-ink-fill') + draw(cloak, 1.4) + lines.map((d) => draw(d, 1)).join('');
}

/* 1. a lone traveller wading through a bank of cloud under a black sky */
function cloudBank(uid) {
  const rand = rng(11);
  const stars = Array.from({ length: 30 }, () => [rand() * 400, 20 + rand() * 80, 0.4 + rand() * 0.8]);
  const mound = cumulus(96, 330, 104, rand, [10, 26], 20);
  const bank = cumulus(-14, 414, 150, rand, [7, 20], 14);
  const front = cumulus(150, 330, 186, rand, [6, 13], 8);
  const wisps = [[20, 232, 120], [220, 230, 150], [70, 248, 260]].map(([x, y, w]) => `M${x} ${y} C${x + w * 0.3} ${y - 4} ${x + w * 0.6} ${y + 3} ${x + w} ${y - 1}`);
  return fill('M0 0H400V160H0Z', 'fxsc-ink-fill')
    + dots(stars, 'fxsc-paper-fill')
    + shape(`${mound.d.replace('M96 104', 'M64 150 C78 128 88 110 96 104')} L330 170 L64 170 Z`, 'fxsc-paper') + hatch(cloudShade(mound.valleys))
    + shape(`${bank.d} L414 270 L-14 270 Z`, 'fxsc-paper') + hatch(cloudShade(bank.valleys))
    + traveller(232, 196, 0.86, 1, `${uid}-c`)
    + fill(`${front.d} L330 270 L150 270 Z`, 'fxsc-paper') + draw(front.d) + hatch(cloudShade(front.valleys))
    + wisps.map((d) => draw(d, 1)).join('');
}

/* 2. an inset close-up: the hooded face in profile, lines radiating around it */
function hoodFace(uid) {
  const hood = 'M168 40 C215 18 270 40 280 95 C290 150 276 200 296 270 L150 270 C160 240 186 222 196 198 C206 172 208 120 196 92 C188 74 178 62 160 60 Z';
  const face = 'M168 60 C156 66 150 80 150 92 C149 98 147 102 145 106 L134 122 C133 125 137 127 143 127 C141 130 140 133 142 135 C140 138 141 141 145 142 C145 148 146 153 149 157 C156 166 166 172 178 174 L186 202 L198 200 C206 168 206 118 194 90 C186 72 178 62 168 60 Z';
  const hair = 'M174 62 C196 80 206 130 198 200 L188 202 C192 160 190 112 172 70 Z';
  const rays = [[120, 60, 96, 40], [112, 104, 84, 98], [116, 150, 90, 164], [146, 36, 136, 12], [232, 24, 244, 4], [290, 64, 314, 50], [300, 122, 328, 124], [122, 192, 98, 214]]
    .map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`);
  const strands = ['M178 70 C190 96 194 140 190 196', 'M186 74 C198 104 201 150 196 198'];
  const clip = `${uid}-hood`;
  return `<defs><clipPath id="${clip}"><path d="${hood}"/></clipPath></defs>`
    + rays.map((d) => draw(d, 1)).join('')
    + fill(hood, 'fxsc-tone') + hatch(boxHatch(214, 30, 86, 240, 4.2, 64), clip) + draw(hood, 1.6)
    + shape(face, 'fxsc-paper') + fill(hair, 'fxsc-ink-fill')
    + strands.map((d) => draw(d, 0.8)).join('')
    + draw('M152 104 C156 106 161 106 164 104', 1.2) + draw('M150 96 C155 92 162 92 167 95', 1.2) + draw('M143 135 L148 135', 1)
    + draw('M196 92 C206 118 206 168 196 198', 1.2);
}

/* 3. a pale moon sphere, stippled and hatched, low over the plain; the red disc waits between two slabs */
function moonSphere(uid) {
  const rand = rng(23);
  const [cx, cy, r] = [176, 112, 70];
  const stipple = [];
  while (stipple.length < 170) {
    const x = cx + (rand() * 2 - 1) * r; const y = cy + (rand() * 2 - 1) * r;
    const k = ((x - cx) / r + 1) / 2;
    if ((x - cx) ** 2 + (y - cy) ** 2 < (r - 2) ** 2 && rand() < 0.06 + k * k) stipple.push([x, y, 0.45 + rand() * 0.75]);
  }
  const shade = [];
  for (let y = cy - r + 5; y < cy + r - 3; y += 3.8) { const h = Math.sqrt(r * r - (y - cy) ** 2); shade.push([cx + h * 0.45, y, cx + h - 1.2, y]); }
  const ground = Array.from({ length: 40 }, () => { const x = rand() * 400; const y = 204 + rand() * 44; return [x, y, x + 5 + rand() * 18, y]; });
  const sphere = disc(cx, cy, r);
  const cloud = cumulus(250, 420, 60, rand, [6, 14], 8);
  return shape(`${cloud.d} L420 74 L250 74 Z`, 'fxsc-paper') + hatch(cloudShade(cloud.valleys))
    + shape('M250 76 H268 V200 H250 Z', 'fxsc-paper') + shape('M273 70 H293 V200 H273 Z', 'fxsc-paper')
    + hatch([...boxHatch(250, 76, 18, 124, 3, 90), ...boxHatch(273, 70, 20, 130, 3, 90)])
    + fill(disc(271, 184, 14), 'fxsc-spot')
    + draw('M0 200 L400 200', 1.2) + hatch(ground)
    + shape(sphere, 'fxsc-paper') + hatch(shade) + dots(stipple, 'fxsc-ink-fill')
    + draw(`M${cx - 30} ${cy - 22} a9 6 0 1 1 18 0 a9 6 0 1 1 -18 0`, 0.9) + draw(`M${cx + 6} ${cy + 30} a6 4 0 1 1 12 0 a6 4 0 1 1 -12 0`, 0.9)
    + traveller(84, 202, 0.46, -1, `${uid}-t`);
}

/* stairs that climb away from the viewer, narrowing as they rise */
function flight(rand) {
  const out = { fills: '', risers: [], lines: [] };
  const STEPS = 9;
  for (let i = STEPS - 1; i >= 0; i -= 1) {
    const y = 226 - i * 13; const w = 92 - i * 7.5; const c = 196 + i * 5;
    const ny = y - 13; const nw = 92 - (i + 1) * 7.5; const nc = 196 + (i + 1) * 5;
    const tread = `M${r1(c - w)} ${r1(y - 6)} L${r1(c + w)} ${r1(y - 6)} L${r1(nc + nw)} ${r1(ny)} L${r1(nc - nw)} ${r1(ny)} Z`;
    const riser = `M${r1(c - w)} ${y} L${r1(c + w)} ${y} L${r1(c + w)} ${r1(y - 6)} L${r1(c - w)} ${r1(y - 6)} Z`;
    out.fills += fill(tread, 'fxsc-paper') + fill(riser, 'fxsc-paper');
    out.lines.push(tread, riser);
    for (let k = c - w + 2; k < c + w; k += 2.6 + rand()) out.risers.push([k, y - 5.5, k + (rand() - 0.5), y - 0.5]);
  }
  return out;
}

/* 4. stone stairs climbing to a gate of two slabs with the red disc between them, under an inked cloud */
function stairs(uid) {
  const rand = rng(37);
  const cloud = cumulus(-10, 410, 62, rand, [9, 20], 12, -1);
  const f = flight(rand);
  const plain = Array.from({ length: 26 }, () => { const x = rand() * 400; const y = 132 + rand() * 80; return [x, y, x + 6 + rand() * 14, y]; });
  return fill(`${cloud.d} L410 0 L-10 0 Z`, 'fxsc-ink-fill') + draw(cloud.d, 1.2)
    + draw('M0 128 L400 128', 1) + hatch(plain)
    + fill(disc(244, 92, 22), 'fxsc-spot')
    + shape('M206 44 H224 V112 H206 Z', 'fxsc-paper') + shape('M266 40 H286 V112 H266 Z', 'fxsc-paper')
    + hatch([...boxHatch(206, 44, 18, 68, 2.8, 90), ...boxHatch(266, 40, 20, 72, 2.8, 90)])
    + f.fills + hatch(f.risers) + f.lines.map((d) => draw(d, 1)).join('')
    + draw('M104 226 L188 113', 1.2) + draw('M288 226 L328 113', 1.2)
    + traveller(214, 170, 0.5, -1, `${uid}-t`);
}

/* the skyline: blocks with a hatched shadow side and lit windows */
function skyline(rand) {
  let d = 'M-5 182';
  const windows = []; const shade = []; const tops = [];
  let x = -5;
  while (x < 405) {
    const w = 24 + rand() * 30; const h = 60 + rand() * 96; const y = 182 - h;
    d += ` L${r1(x)} ${r1(y)} L${r1(x + w)} ${r1(y)} L${r1(x + w)} 182`;
    shade.push(...boxHatch(x + w * 0.72, y, w * 0.28, h, 2.4, 90));
    for (let wy = y + 8; wy < 172; wy += 9) for (let wx = x + 4; wx < x + w * 0.66; wx += 6.5) if (rand() < 0.5) windows.push([wx, wy, 2.4, 3.6]);
    if (rand() < 0.5) tops.push(`M${r1(x + w * 0.4)} ${r1(y)} L${r1(x + w * 0.4)} ${r1(y - 10 - rand() * 12)}`);
    x += w + 3 + rand() * 5;
    d += ` L${r1(x)} 182`;
  }
  return { d: `${d} L405 182 L405 270 L-5 270 Z`, windows, shade, tops };
}

/* 5. the city at night under a red moon, the traveller watching from a ledge */
function city(uid) {
  const rand = rng(51);
  const sky = skyline(rand);
  const ledge = 'M-5 212 C80 204 150 208 236 220 L236 270 L-5 270 Z';
  return fill('M0 0H400V190H0Z', 'fxsc-ink-fill')
    + fill(disc(304, 70, 30), 'fxsc-spot')
    + shape(sky.d, 'fxsc-paper') + hatch(sky.shade)
    + `<g data-fill class="fxsc-ink-fill">${sky.windows.map(([a, b, w, h]) => `<rect x="${r1(a)}" y="${r1(b)}" width="${w}" height="${h}"/>`).join('')}</g>`
    + sky.tops.map((t) => draw(t, 1)).join('')
    + shape(ledge, 'fxsc-tone') + hatch(boxHatch(0, 214, 232, 56, 5, 70), `${uid}-l`)
    + `<defs><clipPath id="${uid}-l"><path d="${ledge}"/></clipPath></defs>`
    + traveller(120, 214, 0.86, -1, `${uid}-t`);
}

export const PANELS = [
  { art: cloudBank, cap: 'In a land of endless cloud, a lone traveller walks toward the light.', at: 'tl' },
  { art: hoodFace, cap: 'The mist parts. She lifts her eyes.', at: 'br' },
  { art: moonSphere, cap: 'A pale moon hangs low, close enough to touch.', at: 'tl' },
  { art: stairs, cap: 'The stairs climb to a door of red light.', at: 'br' },
  { art: city, cap: 'Beyond it, a city that never sleeps.', at: 'tl' },
];

export const panelSvg = (i, uid) => `<svg class="fxsc-art" viewBox="${VIEW}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${PANELS[i].art(`${uid}-${i}`)}</svg>`;
