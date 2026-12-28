"""Builds the README graphics. Text becomes outlines, so it looks the same everywhere.

Needs fonttools and the Poppins and Lora fonts:
    python scripts/build_assets.py [FONT_DIR]
"""
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONTS = Path(sys.argv[1] if len(sys.argv) > 1 else "/usr/share/fonts/truetype/google-fonts")
OUT = Path(__file__).resolve().parent.parent / "assets"
ORANGE, BLUE, GREEN, INK = "#d97757", "#6a9bcc", "#788c5d", "#141413"
THEMES = {
    "light": dict(bg="#faf9f5", fg="#141413", dim="#6b6a63", track="#e8e6dc", card="#ffffff"),
    "dark": dict(bg="#141413", fg="#faf9f5", dim="#b0aea5", track="#30302d", card="#1f1e1d"),
}
FILES = {"head": "Poppins-Bold.ttf", "label": "Poppins-Medium.ttf", "body": "Lora-Variable.ttf"}
_cache = {}


def font(kind):
    if kind not in _cache:
        f = TTFont(FONTS / FILES[kind])
        _cache[kind] = (f, f.getGlyphSet(), f.getBestCmap(), f["head"].unitsPerEm)
    return _cache[kind]


def width(s, size, kind="label", track=0):
    _, gs, cmap, upm = font(kind)
    return sum(gs[cmap[ord(c)]].width * size / upm + track for c in s) - track


def text(s, x, y, size, fill, kind="label", anchor="start", track=0):
    _, gs, cmap, upm = font(kind)
    w = width(s, size, kind, track)
    x -= {"start": 0, "middle": w / 2, "end": w}[anchor]
    k, pen = size / upm, SVGPathPen(gs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    for c in s:
        g = gs[cmap[ord(c)]]
        g.draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        x += g.width * k + track
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>'


def rect(x, y, w, h, fill, r=12, extra=""):
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{r}" fill="{fill}" {extra}/>'


def block(label, x, y, w, h, fill, size=20, color=INK):
    assert width(label, size) < w - 16, f"{label!r} does not fit"
    return rect(x, y, w, h, fill) + text(label, x + w / 2, y + h / 2 + size * 0.35, size, color, anchor="middle")


def svg(w, h, title, body, bg, r=24):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-label="{title}">'
            f"<title>{title}</title>{rect(0, 0, w, h, bg, r)}{body}</svg>\n")


def hero(t, animated=True, h=560, r=24):
    x0, x1, dy = 236, 1200, (h - 560) / 2
    span = x1 - x0
    y1, y2, bh = 318 + dy, 398 + dy, 60
    anim = (lambda a, b, attr: f'<animate attributeName="{attr}" from="{a}" to="{b}" dur="9s" begin="0.4s" fill="freeze"/>') if animated else (lambda *_: "")
    b = text("meanwhile", 74, 172 + dy, 132, t["fg"], "head", track=-4)
    b += rect(74 + width("meanwhile", 132, "head", -4) + 14, 148 + dy, 24, 24, ORANGE, 12)
    b += text("Your build is running. Claude keeps working.", 80, 236 + dy, 33, t["dim"], "body")
    b += text("background", 80, y1 + 37, 20, t["dim"]) + text("claude", 80, y2 + 37, 20, t["dim"])
    b += rect(x0, y1, span, bh, t["track"]) + rect(x0, y2, span, bh, t["track"])
    b += f'<clipPath id="c"><rect x="{x0}" y="{y1 - 20}" width="{span}" height="190">{anim(0, span, "width")}</rect></clipPath><g clip-path="url(#c)">'
    b += rect(x0, y1, span, bh, ORANGE) + text("npm run build", x0 + 24, y1 + 37, 20, INK)
    gap, x = 6, x0
    parts = [("write the tests", .27, BLUE), ("next feature", .29, GREEN), ("review the diff", .26, BLUE)]
    for label, frac, col in parts:
        b += block(label, x, y2, span * frac - gap, bh, col)
        x += span * frac
    b += block("next step", x, y2, x1 - x, bh, GREEN)
    b += "</g>"
    b += (f'<rect x="{x1 - 2}" y="{y1 - 18}" width="4" height="{y2 + bh - y1 + 36}" rx="2" fill="{t["fg"]}">'
          f'{anim(x0 - 2, x1 - 2, "x")}</rect>')
    b += text("start", x0, y2 + bh + 46, 18, t["dim"]) + text("done", x1, y2 + bh + 46, 18, t["dim"], anchor="end")
    return svg(1280, h, "meanwhile: your build is running, Claude keeps working", b, t["bg"], r)


def compare(t):
    x0, h = 80, 56
    edit, build, tests, review, read = 120, 460, 210, 200, 122
    b = (f'<defs><pattern id="p" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
         f'<rect width="14" height="14" fill="{t["track"]}"/><rect width="5" height="14" fill="{t["dim"]}" opacity=".35"/></pattern></defs>')
    g = 6
    y = 118
    b += text("Without", x0, y - 30, 30, t["fg"], "head")
    x = x0
    b += block("edit", x, y, edit - g, h, GREEN); x += edit
    b += rect(x, y, build - g, h, ORANGE) + text("npm run build", x + (build - g) / 2, y + 35, 20, INK, anchor="middle")
    b += rect(x, y + h + g, build - g, h, "url(#p)")
    b += rect(x + build / 2 - 74, y + h + g + 11, 142, 34, t["bg"], 8)
    b += text("Claude waits", x + (build - g) / 2, y + h + g + 35, 19, t["fg"], anchor="middle"); x += build
    b += block("read result", x, y, read + 14 - g, h, ORANGE, 18); x += read + 14
    b += block("write the tests", x, y, tests - g, h, BLUE); x += tests
    b += block("review the diff", x, y, review - g, h, BLUE); x += review
    end1 = x - g
    y = 342
    b += text("With meanwhile", x0, y - 30, 30, t["fg"], "head")
    x = x0
    b += block("edit", x, y + h + g, edit - g, h, GREEN); x += edit
    b += rect(x, y, build - g, h, ORANGE) + text("npm run build", x + (build - g) / 2, y + 35, 20, INK, anchor="middle")
    b += block("write the tests", x, y + h + g, tests - g, h, BLUE)
    b += block("review the diff", x + tests, y + h + g, build - tests - g, h, BLUE); x += build
    b += block("read result", x, y + h + g, read + 14 - g, h, ORANGE, 18); x += read + 14
    end2 = x - g
    b += f'<path d="M{end2 + 2} 325V{y + 2 * h + g + 14}M{end1} 196V{y + 2 * h + g + 14}" stroke="{t["dim"]}" stroke-width="2" stroke-dasharray="4 7"/>'
    ym = y + h + g + h / 2
    b += f'<path d="M{end2 + 16} {ym}H{end1 - 12}M{end2 + 28} {ym - 9}l-12 9 12 9M{end1 - 24} {ym - 9}l12 9-12 9" fill="none" stroke="{t["fg"]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    b += text("time you get back", (end1 + end2) / 2, ym - 26, 22, t["fg"], anchor="middle")
    b += text("Illustration, not a benchmark.", x0, 522, 18, t["dim"], "body")
    return svg(1280, 556, "Without meanwhile Claude waits for the build. With it, Claude writes tests and reviews the diff during the build.", b, t["bg"])


def guard(t):
    cards = [
        (ORANGE, "1", "Foreground", ["Claude is about to run", "npm run build and wait."]),
        (BLUE, "2", "Guard", ["The hook denies it and", "tells Claude why."]),
        (GREEN, "3", "Meanwhile", ["Build in the background,", "work in the front."]),
    ]
    w, gap, b = 344, 44, ""
    for i, (col, n, head, lines) in enumerate(cards):
        x = 80 + i * (w + gap)
        b += rect(x, 60, w, 240, t["card"], 20, f'stroke="{t["track"]}" stroke-width="2"')
        b += f'<circle cx="{x + 52}" cy="112" r="24" fill="{col}"/>' + text(n, x + 52, 120, 23, INK, "head", "middle")
        b += text(head, x + 92, 122, 28, t["fg"], "head")
        for j, line in enumerate(lines):
            b += text(line, x + 28, 192 + j * 36, 24, t["dim"], "body")
        if i < 2:
            ax = x + w + 12
            b += f'<path d="M{ax} 180h20m-9-9 9 9-9 9" fill="none" stroke="{t["fg"]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    return svg(1280, 360, "The guard denies a long foreground command, and Claude restarts it in the background and keeps working.", b, t["bg"])


def icon():
    b = rect(96, 150, 320, 84, ORANGE, 24)
    b += rect(96, 278, 148, 84, BLUE, 24) + rect(268, 278, 148, 84, GREEN, 24)
    return svg(512, 512, "meanwhile", b, THEMES["dark"]["bg"], 0)


for name, theme in THEMES.items():
    for fn in (hero, compare, guard):
        (OUT / f"{fn.__name__}-{name}.svg").write_text(fn(theme), encoding="utf-8")
(OUT / "social-preview.svg").write_text(hero(THEMES["light"], False, 640, 0), encoding="utf-8")
(OUT / "icon.svg").write_text(icon(), encoding="utf-8")
