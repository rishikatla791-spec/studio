"""Build a complete colour system from one brand colour (and an optional spark colour). Free, local, no dependencies.

    python palette.py --brand "#6a4df4" --spark "#ff2e63" --name rishi --out tokens.css
    python palette.py --brand "#ff2e63" --name stellar --default-theme dark --out stellar-tokens.css --html swatches.html

What it makes (all in OKLCH, clipped to sRGB, contrast-checked with WCAG 2):
  * primitives   --<name>-brand-50..950, -spark-50..950, -neutral-50..950 (tinted toward the brand hue),
                 -success/-warning/-danger/-info-50..950
  * semantic     light and dark themes: --bg, --bg-2, --surface, --surface-2, --ink, --ink-soft, --ink-faint, --line,
                 --line-strong, --brand, --brand-hover, --brand-press, --on-brand, --brand-soft, --brand-text, --spark (exact),
                 --spark-strong, --on-spark, --spark-text, --focus, and for each status: --ok/--warn/--bad/--info (+ -soft, -text, on-)
  * kit aliases  --ground, --ground-2, --accent, --accent-2, --on-accent, --shade, --glow (so world.css just works)
Themes: :root is the default theme; [data-theme="light"|"dark"] forces one; with no attribute, the OS preference
flips it. Every text/background pairing printed in the report meets its target or is flagged LOW.
"""
import argparse
import math
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
LIGHT = {50: .977, 100: .950, 200: .902, 300: .832, 400: .740, 500: .645, 600: .555, 700: .475, 800: .395, 900: .315, 950: .225}
CHROMA = {50: .10, 100: .22, 200: .42, 300: .68, 400: .90, 500: 1.0, 600: 1.0, 700: .90, 800: .76, 900: .60, 950: .44}
STATUS_HUE = {"success": 155.0, "warning": 78.0, "danger": 27.0, "info": 245.0}
STATUS_CHROMA = {"success": .16, "warning": .16, "danger": .20, "info": .15}


# ---------------------------------------------------------------- colour maths (Björn Ottosson's OKLab)
def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * (c ** (1 / 2.4)) - 0.055


def hex_to_rgb(h):
    h = h.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def rgb_to_hex(rgb):
    return "#%02x%02x%02x" % tuple(max(0, min(255, round(c * 255))) for c in rgb)


def rgb_to_oklch(rgb):
    r, g, b = (srgb_to_linear(c) for c in rgb)
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l_, m_, s_ = l ** (1 / 3), m ** (1 / 3), s ** (1 / 3)
    L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_
    a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_
    b2 = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    return L, math.hypot(a, b2), math.degrees(math.atan2(b2, a)) % 360


def oklch_to_linear(L, C, H):
    a, b = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)


def oklch_to_hex(L, C, H):
    """Clip to sRGB by reducing chroma (keeps lightness and hue, so ramps stay even)."""
    lo, hi = 0.0, C
    for _ in range(24):
        r, g, b = oklch_to_linear(L, hi, H)
        if all(-1e-4 <= c <= 1 + 1e-4 for c in (r, g, b)):
            break
        mid = (lo + hi) / 2
        r, g, b = oklch_to_linear(L, mid, H)
        if all(-1e-4 <= c <= 1 + 1e-4 for c in (r, g, b)):
            lo = mid
        else:
            hi = mid
        if hi - lo < 1e-4:
            hi = lo
    r, g, b = oklch_to_linear(L, hi, H)
    return rgb_to_hex(tuple(linear_to_srgb(max(0, min(1, c))) for c in (r, g, b)))


def luminance(hexc):
    r, g, b = (srgb_to_linear(c) for c in hex_to_rgb(hexc))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


# ---------------------------------------------------------------- ramps
def light_shift(H, L_step, L_from, amount):
    """Blue-violets read as plain blue when they get pale at a constant OKLCH hue; nudging the hue toward purple as
    the step gets lighter keeps tints lavender. amount=None picks 12 degrees for hues 255-300 and 0 elsewhere."""
    if amount is None:
        amount = 12.0 if 255 <= H <= 300 else 0.0
    if L_step <= L_from:
        return H
    return H + amount * min(1.0, (L_step - L_from) / max(1e-6, .977 - L_from))


def warm_drift(H, L_step, L_from):
    """Yellows, ambers and oranges go olive when darkened at constant hue; hand-tuned palettes (Tailwind amber
    95 -> 46) swing them toward orange-brown. Up to -25 degrees at the darkest step, only for hues 40-110."""
    if not (40 <= H <= 110) or L_step >= L_from:
        return H
    k = 25 * (1 - abs(H - 80) / 45)
    return H - max(0, k) * min(1, (L_from - L_step) / max(1e-6, L_from - .225))


def ramp_from_colour(hexc, shift_amount=None):
    """An 11-step ramp that passes exactly through the given colour at its nearest lightness step."""
    L, C, H = rgb_to_oklch(hex_to_rgb(hexc))
    anchor = min(STEPS, key=lambda s: abs(LIGHT[s] - L))
    peak = C / CHROMA[anchor]
    shift = L - LIGHT[anchor]
    out = {}
    for s in STEPS:
        # the anchor keeps the exact colour; the shift fades toward the ends so 50 and 950 stay usable
        fade = 1 - min(1, abs(STEPS.index(s) - STEPS.index(anchor)) / 5)
        Hs = warm_drift(light_shift(H, LIGHT[s], L, shift_amount), LIGHT[s], L)
        out[s] = hexc.lower() if s == anchor else oklch_to_hex(LIGHT[s] + shift * fade, peak * CHROMA[s], Hs)
    return out, anchor, (L, C, H)


def ramp_from_hue(hue, chroma):
    return {s: oklch_to_hex(LIGHT[s], chroma * CHROMA[s], warm_drift(hue, LIGHT[s], LIGHT[500])) for s in STEPS}


def neutral_ramp(hue, tint, shift_amount=None):
    """Neutrals lean toward the brand hue: more tint in the mid-tones, almost none at the paper end."""
    curve = {50: .55, 100: .7, 200: .85, 300: 1.0, 400: 1.0, 500: 1.0, 600: 1.0, 700: 1.05, 800: 1.15, 900: 1.3, 950: 1.45}
    return {s: oklch_to_hex(LIGHT[s], tint * curve[s], light_shift(hue, LIGHT[s], .5, shift_amount)) for s in STEPS}


def harmonise(anchor, brand_h):
    """Material's rule: rotate a status hue toward the brand by min(half the gap, 15 degrees); if it then sits within
    25 degrees of the brand, push it out so 'success' never looks like the brand."""
    d = ((brand_h - anchor + 180) % 360) - 180
    h = anchor + max(-15, min(15, d / 2))
    gap = ((brand_h - h + 180) % 360) - 180
    if abs(gap) < 25:
        h = brand_h - 25 if gap > 0 else brand_h + 25
    return h % 360


def first_meeting(ramp, bg, need, order):
    for s in order:
        if contrast(ramp[s], bg) >= need:
            return s
    return order[-1]


def on_colour(fill):
    return "#ffffff" if contrast("#ffffff", fill) >= contrast("#0b0714", fill) else "#0b0714"


def apca(txt, bg):
    """APCA-W3 0.0.98G-4g Lc (signed: + dark text on light). Second gate for body text and dark themes."""
    def Y(h):
        r, g, b = hex_to_rgb(h)
        y = 0.2126729 * r ** 2.4 + 0.7151522 * g ** 2.4 + 0.0721750 * b ** 2.4
        return y if y > 0.022 else y + (0.022 - y) ** 1.414
    t, b = Y(txt), Y(bg)
    if abs(b - t) < 0.0005:
        return 0.0
    if b > t:
        v = (b ** 0.56 - t ** 0.57) * 1.14
        return 0.0 if v < 0.1 else (v - 0.027) * 100
    v = (b ** 0.65 - t ** 0.62) * 1.14
    return 0.0 if v > -0.1 else (v + 0.027) * 100


def rgb_triplet(hexc):
    return " ".join(str(round(c * 255)) for c in hex_to_rgb(hexc))


# ---------------------------------------------------------------- themes
def build_theme(dark, P, hue):
    n, b, sp = P["neutral"], P["brand"], P["spark"]
    T = {}
    if dark:
        T["bg"] = oklch_to_hex(.155, .028, hue)
        T["bg-2"] = oklch_to_hex(.195, .034, hue)
        T["surface"] = oklch_to_hex(.225, .036, hue)
        T["surface-2"] = oklch_to_hex(.265, .040, hue)
        T["ink"], T["line"], T["line-strong"] = n[50], oklch_to_hex(.31, .04, hue), oklch_to_hex(.40, .045, hue)
        T["ink-soft"] = n[first_meeting(n, T["surface"], 7.0, [300, 200, 100])]
        T["ink-faint"] = n[first_meeting(n, T["surface"], 4.5, [500, 400, 300])]
        bs = first_meeting(b, T["bg"], 3.6, [500, 400, 300])
        T["brand"], T["brand-hover"], T["brand-press"] = b[bs], b[STEPS[STEPS.index(bs) - 1]], b[STEPS[STEPS.index(bs) + 1]]
        T["brand-soft"] = oklch_to_hex(.30, .09, rgb_to_oklch(hex_to_rgb(b[500]))[2])
        T["brand-text"] = b[first_meeting(b, T["surface"], 5.0, [400, 300, 200])]
        T["spark-strong"] = sp[first_meeting(sp, T["bg"], 4.5, [500, 400, 300])]
        T["spark-text"] = sp[first_meeting(sp, T["surface"], 5.0, [400, 300, 200])]
        order_solid, order_text, soft_l = [500, 400, 300], [400, 300, 200], .30
    else:
        T["bg"], T["bg-2"], T["surface"], T["surface-2"] = n[50], n[100], "#ffffff", n[50]
        T["ink"], T["line"], T["line-strong"] = n[950], n[200], n[300]
        T["ink-soft"] = n[first_meeting(n, T["bg-2"], 6.0, [600, 700, 800])]
        T["ink-faint"] = n[first_meeting(n, T["bg-2"], 4.5, [500, 600, 700])]
        bs = first_meeting(b, "#ffffff", 4.6, [500, 600, 700])
        T["brand"], T["brand-hover"], T["brand-press"] = b[bs], b[STEPS[STEPS.index(bs) + 1]], b[STEPS[min(len(STEPS) - 1, STEPS.index(bs) + 2)]]
        T["brand-soft"] = b[100]
        T["brand-text"] = b[first_meeting(b, T["bg-2"], 5.0, [600, 700, 800])]
        T["spark-strong"] = sp[first_meeting(sp, T["bg"], 3.0, [500, 600, 700])]
        T["spark-text"] = sp[first_meeting(sp, T["bg-2"], 4.6, [600, 700, 800])]
        order_solid, order_text, soft_l = [600, 700, 800], [700, 800, 900], None
    # the spark is a signature highlight: keep the exact colour that was chosen. --spark-strong is the nearest step
    # that reaches 3:1 on the ground, for marks that carry meaning; --spark-text is for words.
    T["spark"] = P.get("spark_exact") or T["spark-strong"]
    T["on-brand"], T["on-spark"] = on_colour(T["brand"]), on_colour(T["spark"])
    T["focus"] = b[first_meeting(b, T["bg"], 3.0, [400, 300, 200] if dark else [500, 600, 700])]  # first step a ring can be seen at
    for key, short in (("success", "ok"), ("warning", "warn"), ("danger", "bad"), ("info", "info")):
        r = P[key]
        solid = r[first_meeting(r, T["surface"], 3.0 if dark else 4.5, order_solid)]
        T[short], T["on-" + short] = solid, on_colour(solid)
        T[short + "-soft"] = oklch_to_hex(soft_l, .07, STATUS_HUE[key]) if dark else r[100]
        T[short + "-text"] = r[first_meeting(r, T[short + "-soft"], 4.5, order_text)]
    # kit aliases
    T["ground"], T["ground-2"] = T["bg"], T["bg-2"]
    T["accent"], T["accent-2"], T["on-accent"] = T["brand"], b[300] if dark else b[400], T["on-brand"]
    T["shade"] = rgb_triplet(oklch_to_hex(.10 if dark else .22, .06, hue))
    T["glow"] = "255 255 255" if not dark else rgb_triplet(b[100])
    return T


CHECKS = [("body text", "ink", "bg", 7), ("body on raised", "ink", "surface", 7), ("secondary text", "ink-soft", "bg-2", 4.5),
          ("captions", "ink-faint", "bg-2", 4.5), ("button label", "on-brand", "brand", 4.5), ("brand as text", "brand-text", "bg-2", 4.5),
          ("spark as text", "spark-text", "bg-2", 4.5), ("spark-strong on bg (UI)", "spark-strong", "bg", 3), ("focus ring", "focus", "bg", 3),
          ("ok label", "on-ok", "ok", 4.5), ("warn label", "on-warn", "warn", 4.5), ("bad label", "on-bad", "bad", 4.5), ("info label", "on-info", "info", 4.5),
          ("ok text on soft", "ok-text", "ok-soft", 4.5), ("warn text on soft", "warn-text", "warn-soft", 4.5), ("bad text on soft", "bad-text", "bad-soft", 4.5),
          ("info text on soft", "info-text", "info-soft", 4.5)]


def block(T, indent="  "):
    order = ["bg", "bg-2", "surface", "surface-2", "ink", "ink-soft", "ink-faint", "line", "line-strong", "brand", "brand-hover", "brand-press",
             "on-brand", "brand-soft", "brand-text", "spark", "spark-strong", "on-spark", "spark-text", "focus"]
    for s in ("ok", "warn", "bad", "info"):
        order += [s, "on-" + s, s + "-soft", s + "-text"]
    order += ["ground", "ground-2", "accent", "accent-2", "on-accent", "shade", "glow"]
    return "\n".join(f"{indent}--{k}: {T[k]};" for k in order)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--brand", required=True, help="the action colour, hex")
    ap.add_argument("--spark", default=None, help="the signature highlight colour, hex (default: brand hue + 150 degrees)")
    ap.add_argument("--name", default="brand", help="prefix for the primitive tokens")
    ap.add_argument("--tint", type=float, default=.018, help="how far neutrals lean to the brand hue (0 = pure grey, .03 = strong)")
    ap.add_argument("--hue-shift", type=float, default=None, help="degrees the light tints lean toward purple (default: 12 for blue-violets, else 0)")
    ap.add_argument("--default-theme", choices=["light", "dark"], default="light")
    ap.add_argument("--neutral-hue", type=float, default=None, help="hue for the neutrals and surfaces (default: the brand hue); e.g. 70 for warm paper")
    ap.add_argument("--scope", default=None, help='put the semantic tokens under this selector instead of :root, e.g. [data-identity="a"]')
    ap.add_argument("--out", default=None, help="write CSS here (default: print)")
    ap.add_argument("--html", default=None, help="also write a swatch page")
    a = ap.parse_args()

    brand, anchor, (bL, bC, bH) = ramp_from_colour(a.brand, a.hue_shift)
    if a.spark:
        spark, s_anchor, (sL, sC, sH) = ramp_from_colour(a.spark)
    else:
        sH = (bH + 150) % 360
        spark, s_anchor = ramp_from_hue(sH, .2), 500
    nH = bH if a.neutral_hue is None else a.neutral_hue
    spark_exact = a.spark.lower() if a.spark else None
    P = {"brand": brand, "spark": spark, "neutral": neutral_ramp(nH, a.tint, a.hue_shift if a.neutral_hue is None else 0)}
    for k in STATUS_HUE:
        P[k] = ramp_from_hue(harmonise(STATUS_HUE[k], bH), STATUS_CHROMA[k])
    P["spark_exact"] = spark_exact
    light, dark = build_theme(False, P, nH), build_theme(True, P, nH)
    first, second = (light, dark) if a.default_theme == "light" else (dark, light)
    other = "dark" if a.default_theme == "light" else "light"

    css = [f"/* {a.name} colour system: generated by site-craft/scripts/palette.py",
           f" * brand {a.brand} (oklch {bL:.3f} {bC:.3f} {bH:.1f}, sits at step {anchor}) · spark {a.spark or 'derived'} (hue {sH:.1f}) · neutral tint {a.tint}",
           " * Do not edit the values by hand: change the inputs and regenerate, so every pairing stays contrast-checked. */",
           ":root {"]
    for ramp in ("brand", "spark", "neutral", "success", "warning", "danger", "info"):
        css.append("  " + " ".join(f"--{a.name}-{ramp}-{s}: {P[ramp][s]};" for s in STEPS))
    if a.scope:
        sc = a.scope
        css += ["}", "", f"/* semantic tokens scoped to {sc}: default theme = {a.default_theme} */",
                f"{sc}, {sc}[data-theme=\"{a.default_theme}\"] {{", f"  color-scheme: {a.default_theme};", block(first), "}",
                f"{sc}[data-theme=\"{other}\"] {{", f"  color-scheme: {other};", block(second), "}", ""]
    else:
        css += ["}", "", f"/* semantic tokens: default theme = {a.default_theme} */", f":root, [data-theme=\"{a.default_theme}\"] {{",
                f"  color-scheme: {a.default_theme};", block(first), "}", f"[data-theme=\"{other}\"] {{", f"  color-scheme: {other};", block(second), "}",
                f"@media (prefers-color-scheme: {other}) {{", "  :root:not([data-theme]) {", f"    color-scheme: {other};", block(second, "    "), "  }", "}", ""]
    text = "\n".join(css)
    if a.out:
        open(a.out, "w", encoding="utf-8", newline="\n").write(text)
    else:
        print(text)

    bad = 0
    for label, T in (("light", light), ("dark", dark)):
        print(f"\n{label} theme")
        for what, fg, bg, need in CHECKS:
            r = contrast(T[fg], T[bg])
            ok = r >= need
            bad += not ok
            print(f"  {'ok ' if ok else 'LOW'} {what:<24} {T[fg]} on {T[bg]}  {r:5.2f}:1 (needs {need})")
        for what, fg, bg, need in (("APCA body text", "ink", "bg", 75), ("APCA secondary", "ink-soft", "bg-2", 60)):
            lc = abs(apca(T[fg], T[bg]))
            ok = lc >= need
            bad += not ok
            print(f"  {'ok ' if ok else 'LOW'} {what:<24} {T[fg]} on {T[bg]}  Lc {lc:5.1f} (needs {need})")
    if a.html:
        rows = []
        for ramp in ("brand", "spark", "neutral", "success", "warning", "danger", "info"):
            cells = "".join(f'<div style="background:{P[ramp][s]};color:{on_colour(P[ramp][s])}"><b>{s}</b>{P[ramp][s]}</div>' for s in STEPS)
            rows.append(f"<h3>{ramp}</h3><div class=r>{cells}</div>")
        html = ("<!doctype html><meta charset=utf-8><title>" + a.name + " swatches</title><style>body{font:14px system-ui;margin:32px;background:#fafafa}"
                ".r{display:grid;grid-template-columns:repeat(11,1fr);border-radius:14px;overflow:hidden}.r div{padding:22px 8px 10px;font:11px ui-monospace,monospace}"
                ".r b{display:block;font:600 13px system-ui}h3{margin:22px 0 8px;text-transform:capitalize}</style><h1>" + a.name + "</h1>" + "".join(rows))
        open(a.html, "w", encoding="utf-8").write(html)
    print(f"\n{'ALL PAIRINGS PASS' if not bad else str(bad) + ' pairings LOW: adjust --brand/--spark lightness and regenerate'}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
