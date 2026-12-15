/* fx/studio/effects/liquid-transition/art.js: the product objects, drawn (no photos). One slot per product in an
 * atlas, 512 x 1024 each, so the shader can stain one object into the next in screen space (Dialed's trick).
 * Two kinds: a drinks can and a coffee or tea pouch. Colours come from the product; text is the look's fonts. */

export const SLOT_W = 512;
export const SLOT_H = 1024;
const FLOOR = 1010;          /* the object's base in slot pixels; the shader draws the contact shadow under it */

const rgbCss = ([r, g, b], a = 1) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${a})`;

function cylinderShade(g, x, w, top, bottom) {
  const sh = g.createLinearGradient(x, 0, x + w, 0);
  sh.addColorStop(0, 'rgb(0 0 0 / .38)');
  sh.addColorStop(0.16, 'rgb(255 255 255 / .10)');
  sh.addColorStop(0.24, 'rgb(255 255 255 / .30)');
  sh.addColorStop(0.33, 'rgb(255 255 255 / 0)');
  sh.addColorStop(0.72, 'rgb(0 0 0 / .04)');
  sh.addColorStop(0.9, 'rgb(0 0 0 / .22)');
  sh.addColorStop(1, 'rgb(0 0 0 / .46)');
  g.fillStyle = sh;
  g.fillRect(x, top, w, bottom - top);
}

function metal(g, x, w) {
  const m = g.createLinearGradient(x, 0, x + w, 0);
  m.addColorStop(0, '#8E939B'); m.addColorStop(0.25, '#EEF0F3'); m.addColorStop(0.45, '#B9BEC6');
  m.addColorStop(0.75, '#9CA1A9'); m.addColorStop(1, '#6C7178');
  return m;
}

function drawCan(g, x0, p, i, fonts) {
  const w = 300; const x = x0 + (SLOT_W - w) / 2; const top = FLOOR - 860; const bot = FLOOR;
  /* body */
  g.save();
  g.beginPath();
  g.moveTo(x + 18, top + 30); g.quadraticCurveTo(x + 18, top + 6, x + 46, top + 4);
  g.lineTo(x + w - 46, top + 4); g.quadraticCurveTo(x + w - 18, top + 6, x + w - 18, top + 30);
  g.lineTo(x + w, top + 70); g.lineTo(x + w, bot - 60); g.lineTo(x + w - 16, bot - 22);
  g.quadraticCurveTo(x + w - 22, bot, x + w - 60, bot); g.lineTo(x + 60, bot);
  g.quadraticCurveTo(x + 22, bot, x + 16, bot - 22); g.lineTo(x, bot - 60); g.lineTo(x, top + 70); g.closePath();
  g.clip();
  g.fillStyle = rgbCss(p.col);
  g.fillRect(x, top, w, bot - top);
  /* shoulders and base are bare metal */
  g.fillStyle = metal(g, x, w);
  g.fillRect(x, top, w, 74);
  g.fillRect(x, bot - 64, w, 64);
  g.fillStyle = 'rgb(0 0 0 / .16)';
  g.fillRect(x, top + 72, w, 3); g.fillRect(x, bot - 66, w, 3);
  /* the label */
  g.fillStyle = rgbCss(p.on);
  g.translate(x + w * 0.6, (top + bot) / 2);
  g.rotate(-Math.PI / 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 118;
  g.font = `700 ${size}px ${fonts.display}`;
  while (g.measureText(p.name).width > 600 && size > 40) { size -= 6; g.font = `700 ${size}px ${fonts.display}`; }
  g.fillText(p.name, 0, 0);
  g.font = `600 26px ${fonts.mono}`;
  g.globalAlpha = 0.85;
  g.fillText(p.kicker.toUpperCase(), 0, size * 0.62 + 22);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.strokeStyle = rgbCss(p.on, 0.9); g.lineWidth = 4;
  g.beginPath(); g.arc(x + 74, bot - 128, 22, 0, Math.PI * 2); g.stroke();
  g.font = `600 22px ${fonts.mono}`; g.fillStyle = rgbCss(p.on); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(i + 1).padStart(2, '0'), x + 74, bot - 128);
  cylinderShade(g, x, w, top, bot);
  g.restore();
  /* lid */
  g.fillStyle = metal(g, x + 18, w - 36);
  g.beginPath(); g.ellipse(x + w / 2, top + 8, w / 2 - 22, 12, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgb(0 0 0 / .25)'; g.lineWidth = 2; g.stroke();
}

function drawPouch(g, x0, p, i, fonts) {
  const w = 380; const x = x0 + (SLOT_W - w) / 2; const top = FLOOR - 700; const bot = FLOOR;
  g.save();
  /* body: slightly wider at the base, soft corners */
  g.beginPath();
  g.moveTo(x + 14, top + 40); g.lineTo(x + w - 14, top + 40);
  g.bezierCurveTo(x + w - 6, top + 260, x + w + 4, bot - 200, x + w, bot - 30);
  g.quadraticCurveTo(x + w, bot, x + w - 30, bot); g.lineTo(x + 30, bot); g.quadraticCurveTo(x, bot, x, bot - 30);
  g.bezierCurveTo(x - 4, bot - 200, x + 6, top + 260, x + 14, top + 40); g.closePath();
  g.clip();
  g.fillStyle = rgbCss(p.col); g.fillRect(x - 10, top, w + 20, bot - top);
  /* the label panel */
  const lx = x + 46; const lw = w - 92; const ly = top + 190; const lh = 330;
  g.fillStyle = 'rgb(255 255 255 / .9)';
  g.beginPath(); g.roundRect(lx, ly, lw, lh, 18); g.fill();
  g.fillStyle = rgbCss(p.col);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = `600 22px ${fonts.mono}`;
  g.fillText(p.kicker.toUpperCase(), x + w / 2, ly + 52);
  let size = 92;
  g.font = `700 ${size}px ${fonts.display}`;
  while (g.measureText(p.name).width > lw - 40 && size > 36) { size -= 4; g.font = `700 ${size}px ${fonts.display}`; }
  g.fillText(p.name, x + w / 2, ly + 160);
  g.fillRect(x + w / 2 - 40, ly + 196, 80, 4);
  g.font = `500 22px ${fonts.mono}`;
  g.fillText(`No. ${String(i + 1).padStart(2, '0')}  ·  250 g`, x + w / 2, ly + 262);
  /* folds and light */
  cylinderShade(g, x, w, top, bot);
  const fold = g.createLinearGradient(0, bot - 120, 0, bot);
  fold.addColorStop(0, 'rgb(0 0 0 / 0)'); fold.addColorStop(1, 'rgb(0 0 0 / .22)');
  g.fillStyle = fold; g.fillRect(x - 10, bot - 120, w + 20, 120);
  g.restore();
  /* the crimped seal */
  g.fillStyle = rgbCss(p.col.map((v) => v * 0.82));
  g.beginPath(); g.moveTo(x + 10, top + 46);
  for (let k = 0; k <= 24; k += 1) g.lineTo(x + 10 + ((w - 20) * k) / 24, top + (k % 2 ? 0 : 10));
  g.lineTo(x + w - 10, top + 46); g.closePath(); g.fill();
  g.fillStyle = 'rgb(255 255 255 / .22)'; g.fillRect(x + 10, top + 30, w - 20, 3);
  g.fillStyle = 'rgb(0 0 0 / .22)'; g.fillRect(x + 10, top + 46, w - 20, 3);
}

/* returns a canvas holding one slot per product, side by side */
export function drawAtlas(products, kind, fonts) {
  const c = document.createElement('canvas');
  c.width = SLOT_W * products.length;
  c.height = SLOT_H;
  const g = c.getContext('2d');
  products.forEach((p, i) => {
    g.save();
    g.beginPath(); g.rect(i * SLOT_W, 0, SLOT_W, SLOT_H); g.clip();
    if (kind === 'pouch') drawPouch(g, i * SLOT_W, p, i, fonts); else drawCan(g, i * SLOT_W, p, i, fonts);
    g.restore();
  });
  return c;
}

/* the object's footprint inside its slot, as fractions, so the DOM box can match it */
export const FOOTPRINT = { can: { w: 300 / SLOT_W, h: 870 / SLOT_H }, pouch: { w: 380 / SLOT_W, h: 710 / SLOT_H } };
