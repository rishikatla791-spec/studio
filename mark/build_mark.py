"""Build Rishi's mark from the real sky: the Saptarishi (Big Dipper) at true star positions, pearls sized by brightness.

    python build_mark.py --font <path to Bricolage Grotesque variable TTF>

Writes every SVG in this folder (symbol, wordmark, lockups, app icon, favicon, sprite) and prints the geometry.
PNGs are rendered afterwards by render_png.py. Free and local (fontTools).

The seven stars (J2000 right ascension in degrees, declination in degrees, visual magnitude):
  Alkaid 206.885 +49.313 1.86 | Mizar 200.981 +54.925 2.23 | Alioth 193.507 +55.960 1.77 | Megrez 183.857 +57.033 3.31
  Phecda 178.458 +53.695 2.44 | Merak 165.460 +56.382 2.37 | Dubhe 165.932 +61.751 1.79
Projection: equirectangular around the asterism's mean declination (cos 55.7), east to the left as seen in the sky.
Pearl radius follows apparent brightness: r = R * 10^(-0.2 * (m - 1.77)). Dubhe, the pointer star, is the lit pearl.
"""
import argparse
import math
import os

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

HERE = os.path.dirname(os.path.abspath(__file__))

STARS = [  # name, RA deg, Dec deg, magnitude (path order: handle to bowl)
    ("alkaid", 206.885, 49.313, 1.86),
    ("mizar", 200.981, 54.925, 2.23),
    ("alioth", 193.507, 55.960, 1.77),
    ("megrez", 183.857, 57.033, 3.31),
    ("phecda", 178.458, 53.695, 2.44),
    ("merak", 165.460, 56.382, 2.37),
    ("dubhe", 165.932, 61.751, 1.79),
]
PATH = ["alkaid", "mizar", "alioth", "megrez", "dubhe", "merak", "phecda", "megrez"]
LIT = "dubhe"

NIGHT, FIRST_LIGHT, EMBER = "#020921", "#F6F6FF", "#FF7A45"
LINE_ON_LIGHT, LINE_ON_NIGHT = "#B4AFEE", "#3A3F82"

SCALE = 10.0  # 1 degree of sky = 10 units
R_BASE = 11.0  # pearl radius for magnitude 1.77
GAP = 7.0  # the line stops this far from each pearl's edge
STROKE = 1.6
PAD = 6.0


def stars():
    cosd = math.cos(math.radians(55.7))
    ra0 = max(s[1] for s in STARS)
    dec0 = max(s[2] for s in STARS)
    out = {}
    for name, ra, dec, mag in STARS:
        x = (ra0 - ra) * cosd * SCALE
        y = (dec0 - dec) * SCALE
        r = R_BASE * 10 ** (-0.2 * (mag - 1.77))
        out[name] = (x, y, r)
    minx = min(v[0] - v[2] for v in out.values())
    miny = min(v[1] - v[2] for v in out.values())
    return {k: (round(x - minx + PAD, 2), round(y - miny + PAD, 2), round(r, 2)) for k, (x, y, r) in out.items()}


def optical(st, boost):
    """Small-size cut: same star positions, pearls boosted so they survive at icon sizes; re-padded to fit."""
    big = {k: (x, y, r * boost) for k, (x, y, r) in st.items()}
    minx = min(x - r for x, y, r in big.values())
    miny = min(y - r for x, y, r in big.values())
    return {k: (round(x - minx + PAD, 2), round(y - miny + PAD, 2), round(r, 2)) for k, (x, y, r) in big.items()}


def symbol_parts(st, dots_only=False, on_night=False, lit_color=EMBER, stroke=STROKE, gap=GAP):
    ink = FIRST_LIGHT if on_night else NIGHT
    line = LINE_ON_NIGHT if on_night else LINE_ON_LIGHT
    parts = []
    if not dots_only:
        segs = []
        for a, b in zip(PATH, PATH[1:]):
            (x1, y1, r1), (x2, y2, r2) = st[a], st[b]
            d = math.hypot(x2 - x1, y2 - y1)
            ux, uy = (x2 - x1) / d, (y2 - y1) / d
            sx, sy = x1 + ux * (r1 + gap), y1 + uy * (r1 + gap)
            ex, ey = x2 - ux * (r2 + gap), y2 - uy * (r2 + gap)
            segs.append(f"M{sx:.2f} {sy:.2f}L{ex:.2f} {ey:.2f}")
        parts.append(f'<path d="{"".join(segs)}" fill="none" stroke="{line}" stroke-width="{stroke}" stroke-linecap="round"/>')
    for name, (x, y, r) in st.items():
        fill = lit_color if name == LIT else ink
        parts.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}"/>')
    return parts


def bounds(st):
    w = max(x + r for x, y, r in st.values()) + PAD
    h = max(y + r for x, y, r in st.values()) + PAD
    return round(w, 2), round(h, 2)


def svg(w, h, body, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2f} {h:.2f}" role="img" aria-label="{title}">'
            f'<title>{title}</title>{"".join(body)}</svg>\n')


def font_instance(path):
    f = TTFont(path)
    return instancer.instantiateVariableFont(f, {"wght": 600, "opsz": 96, "wdth": 100})


def wordmark_parts(font, on_night=False, lit=True):
    """'rishi' with dotless i's and pearl dots. Returns (parts, width, height, xheight_top, baseline) in SVG units."""
    gs = font.getGlyphSet()
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    ink = FIRST_LIGHT if on_night else NIGHT
    letters = ["r", "ı", "s", "h", "ı"]
    names = [cmap[ord(c)] for c in letters]
    tracking = -12
    # the i's dot: the contour of 'i' that sits above the dotless body
    rec = DecomposingRecordingPen(gs)
    gs[cmap[ord("i")]].draw(rec)
    contours, cur = [], []
    for op, args in rec.value:
        cur.append((op, args))
        if op in ("closePath", "endPath"):
            contours.append(cur)
            cur = []
    top = None
    for c in contours:
        pts = [p for _, a in c for p in a]
        if not pts:
            continue
        ys = [p[1] for p in pts]
        if top is None or min(ys) > top[0]:
            top = (min(ys), max(ys), min(p[0] for p in pts), max(p[0] for p in pts))
    dot_cx = (top[2] + top[3]) / 2
    dot_cy = (top[0] + top[1]) / 2
    dot_r = max(top[3] - top[2], top[1] - top[0]) / 2 * 1.06
    asc = font["OS/2"].sCapHeight or 700
    x = 0
    paths = []
    dots = []
    bp_all = []
    for i, (ch, gname) in enumerate(zip(letters, names)):
        pen = SVGPathPen(gs)
        tp = TransformPen(pen, (1, 0, 0, -1, x, 0))
        gs[gname].draw(tp)
        paths.append(pen.getCommands())
        b = BoundsPen(gs)
        gs[gname].draw(b)
        if b.bounds:
            bp_all.append((b.bounds[0] + x, b.bounds[1], b.bounds[2] + x, b.bounds[3]))
        if ch == "ı":
            dots.append((x + dot_cx, -dot_cy, dot_r))
        x += hmtx[gname][0] + (tracking if i < len(letters) - 1 else 0)
    # the pearl i-dots are wider than the stems, so they set the side edges too (the last dot was clipped before 2026-12-09)
    minx = min(min(b[0] for b in bp_all), min(d[0] - d[2] for d in dots))
    maxx = max(max(b[2] for b in bp_all), max(d[0] + d[2] for d in dots))
    miny_font = min(b[1] for b in bp_all)  # descender side (font units, y up)
    maxy_font = max(max(b[3] for b in bp_all), max(-d[1] + d[2] for d in dots))
    pad = 0
    w = maxx - minx + pad * 2
    h = maxy_font - miny_font + pad * 2
    dx, dy = -minx + pad, maxy_font + pad
    body = [f'<g transform="translate({dx:.2f} {dy:.2f})"><path d="{" ".join(paths)}" fill="{ink}"/>']
    for k, (cx, cy, r) in enumerate(dots):
        fill = EMBER if (lit and k == len(dots) - 1) else ink
        body.append(f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}" fill="{fill}"/>')
    body.append("</g>")
    xh = font["OS/2"].sxHeight
    return body, w, h, dy - xh, dy, [(cx + dx, cy + dy, r) for cx, cy, r in dots]


def write(name, text):
    with open(os.path.join(HERE, name), "w", encoding="utf-8") as f:
        f.write(text)
    print("wrote", name)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--font", required=True)
    a = ap.parse_args()
    st = stars()
    w, h = bounds(st)
    print("symbol", w, h)
    for k, v in st.items():
        print(f"  {k:7s} x={v[0]:7.2f} y={v[1]:7.2f} r={v[2]:5.2f}")

    write("symbol.svg", svg(w, h, symbol_parts(st), "Rishi"))
    write("symbol-night.svg", svg(w, h, symbol_parts(st, on_night=True), "Rishi"))
    # small-size cut (under 64px wide): pearls x1.6, no line
    sm = optical(st, 1.6)
    smw, smh = bounds(sm)
    write("symbol-dots.svg", svg(smw, smh, symbol_parts(sm, dots_only=True), "Rishi"))
    write("symbol-dots-night.svg", svg(smw, smh, symbol_parts(sm, dots_only=True, on_night=True), "Rishi"))

    font = font_instance(a.font)
    for night in (False, True):
        body, ww, wh, _, _, _ = wordmark_parts(font, on_night=night)
        write("wordmark-night.svg" if night else "wordmark.svg", svg(ww, wh, body, "rishi"))

    # horizontal lockup (lockup cut: pearls x1.35, line x1.3 so the symbol weighs what the word weighs):
    # Dubhe's centre sits on the i-dot line, Alkaid's foot on the baseline; the i-dots stay ink (one lit pearl per view);
    # the gap is 3.2 i-dot radii
    lk = optical(st, 1.35)
    lkw, lkh = bounds(lk)
    for night in (False, True):
        body, ww, wh, _, baseline, idots = wordmark_parts(font, on_night=night, lit=False)
        lit_x, lit_y, lit_r = idots[-1]
        sx, sy, sr = lk[LIT]
        ax, ay, ar = lk["alkaid"]
        s = (baseline - lit_y) / (ay + ar - sy)
        sym_w, sym_h = lkw * s, lkh * s
        sym_top = lit_y - sy * s
        top = min(0.0, sym_top)
        bottom = max(wh, sym_top + sym_h)
        gap = lit_r * 3.2
        sym = (f'<g transform="translate(0 {sym_top - top:.2f}) scale({s:.4f})">'
               f'{"".join(symbol_parts(lk, on_night=night, stroke=STROKE * 1.3))}</g>')
        word = f'<g transform="translate({sym_w + gap:.2f} {-top:.2f})">{"".join(body)}</g>'
        # the symbol carries PAD on its left; give the word the same air on its right
        write("lockup-night.svg" if night else "lockup.svg", svg(sym_w + gap + ww + PAD * s, bottom - top, [sym, word], "Rishi"))

    # stacked lockup: symbol above, wordmark below at 62% of the symbol width
    body, ww, wh, _, _, _ = wordmark_parts(font, lit=False)  # in a lockup only the symbol is lit
    t = (w * 0.62) / ww
    gap = st[LIT][2] * 2 * 1.2
    total_h = h + gap + wh * t + PAD
    word = f'<g transform="translate({(w - ww * t) / 2:.2f} {h + gap:.2f}) scale({t:.4f})">{"".join(body)}</g>'
    write("lockup-stacked.svg", svg(w, total_h, symbol_parts(st) + [word], "Rishi"))

    # app icon: night rounded square, the icon cut (pearls x1.45, line x1.6) at 76% width, optically centred
    size = 512
    ic = optical(st, 1.45)
    icw, ich = bounds(ic)
    s = size * 0.76 / icw
    ox, oy = (size - icw * s) / 2, (size - ich * s) / 2
    icon = [f'<rect width="{size}" height="{size}" rx="{size * 0.225:.1f}" fill="{NIGHT}"/>',
            f'<g transform="translate({ox:.2f} {oy:.2f}) scale({s:.4f})">'
            f'{"".join(symbol_parts(ic, on_night=True, stroke=STROKE * 1.6, gap=GAP * 1.2))}</g>']
    write("app-icon.svg", svg(size, size, icon, "Rishi"))

    # favicon 32: the dots-only cut at pearls x2.1 on night; favicon 16: the two pointer stars (Dubhe lit, Merak)
    size = 32
    fv = optical(st, 2.1)
    fvw, fvh = bounds(fv)
    s = size * 0.86 / fvw
    ox, oy = (size - fvw * s) / 2, (size - fvh * s) / 2
    fav = [f'<rect width="32" height="32" rx="7" fill="{NIGHT}"/>',
           f'<g transform="translate({ox:.2f} {oy:.2f}) scale({s:.4f})">{"".join(symbol_parts(fv, dots_only=True, on_night=True))}</g>']
    write("favicon.svg", svg(32, 32, fav, "Rishi"))
    fav16 = ['<rect width="16" height="16" rx="3.5" fill="#020921"/>',
             f'<circle cx="8" cy="4.6" r="2.4" fill="{EMBER}"/>', f'<circle cx="8.2" cy="11.4" r="2.1" fill="{FIRST_LIGHT}"/>']
    write("favicon-16.svg", svg(16, 16, fav16, "Rishi"))

    # sprite for inline use: <svg class="sv-mark"><use href="mark/sprite.svg#symbol"/></svg> (uses currentColor + --sv-lit)
    line_parts = []
    for a2, b2 in zip(PATH, PATH[1:]):
        (x1, y1, r1), (x2, y2, r2) = st[a2], st[b2]
        d = math.hypot(x2 - x1, y2 - y1)
        ux, uy = (x2 - x1) / d, (y2 - y1) / d
        line_parts.append(f"M{x1 + ux * (r1 + GAP):.2f} {y1 + uy * (r1 + GAP):.2f}L{x2 - ux * (r2 + GAP):.2f} {y2 - uy * (r2 + GAP):.2f}")
    def sprite_dots(src):
        return "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{"var(--sv-lit, #FF7A45)" if n == LIT else "currentColor"}"/>'
                       for n, (x, y, r) in src.items())
    sprite = (f'<svg xmlns="http://www.w3.org/2000/svg">'
              f'<symbol id="symbol" viewBox="0 0 {w:.2f} {h:.2f}"><path d="{"".join(line_parts)}" fill="none" '
              f'stroke="var(--sv-line, #B4AFEE)" stroke-width="{STROKE}" stroke-linecap="round"/>{sprite_dots(st)}</symbol>'
              f'<symbol id="symbol-dots" viewBox="0 0 {smw:.2f} {smh:.2f}">{sprite_dots(sm)}</symbol></svg>\n')
    write("sprite.svg", sprite)

    # geometry for seven.js (loader path) and the construction drawing
    import json
    geo = {"viewBox": [w, h], "path": PATH, "lit": LIT,
           "stars": {k: {"x": v[0], "y": v[1], "r": v[2], "mag": next(s[3] for s in STARS if s[0] == k),
                         "ra": next(s[1] for s in STARS if s[0] == k), "dec": next(s[2] for s in STARS if s[0] == k)}
                     for k, v in st.items()}}
    write("geometry.json", json.dumps(geo, indent=1))


if __name__ == "__main__":
    main()
