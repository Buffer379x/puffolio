"""Builds every Puffolio brand SVG from one geometry (marks.py) and one typeface.

The wordmark is outlined from Instrument Sans (OFL, fonts/) at wdth 86 / wght 650 with
HarfBuzz kerning, so it renders the same everywhere and needs no font at runtime.
Run from the repository root in a container with fontTools, brotli and uharfbuzz:
    python3 assets/brand/source/build_brand.py
    node assets/brand/source/raster.mjs        (Playwright from web/node_modules)
Writes assets/brand/*.svg; raster.mjs renders the PNGs and favicon.ico and copies
everything to web/public/brand. Nothing in assets/brand is edited by hand.
"""
import io
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import marks  # noqa: E402
import uharfbuzz as hb  # noqa: E402
from fontTools.pens.svgPathPen import SVGPathPen  # noqa: E402
from fontTools.pens.transformPen import TransformPen  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402

here = pathlib.Path(__file__).resolve().parent
out = here.parent

# Brand colors. The same values are the brand tokens in web/src/styles/tokens.css.
c = {
    "ink": "#20261D",  # ink on light backgrounds
    "paper": "#F2F4EA",  # ink on dark backgrounds
    "drop": "#5E8C1E",  # droplet on light, 4:1 on white
    "drop_dark": "#C5F16B",  # droplet on dark, the UI accent
    "tile": "#111411",  # app icon tile
}

WDTH, WGHT, TRACK = 86, 650, -0.012
SIZE, BASELINE, GAP = 46, 47, 12


def wordmark(text="puffolio"):
    src = TTFont(str(here / "fonts" / "instrument-sans-latin-standard-normal.woff2"))
    font = instancer.instantiateVariableFont(src, {"wdth": WDTH, "wght": WGHT})
    buf = io.BytesIO()
    font.flavor = None
    font.save(buf)
    data = buf.getvalue()
    upem = font["head"].unitsPerEm
    face = hb.Face(data)
    hbfont = hb.Font(face)
    hbbuf = hb.Buffer()
    hbbuf.add_str(text)
    hbbuf.guess_segment_properties()
    hb.shape(hbfont, hbbuf, {"kern": True, "liga": False})
    names = font.getGlyphOrder()
    glyphs = font.getGlyphSet()
    scale = SIZE / upem
    x = 0.0
    paths = []
    for info, pos in zip(hbbuf.glyph_infos, hbbuf.glyph_positions):
        name = names[info.codepoint]
        pen = SVGPathPen(glyphs)
        # font units: y up. SVG: y down, baseline at BASELINE.
        tpen = TransformPen(pen, (scale, 0, 0, -scale, x + pos.x_offset * scale, BASELINE))
        glyphs[name].draw(tpen)
        paths.append(pen.getCommands())
        x += pos.x_advance * scale + TRACK * SIZE
    width = x - TRACK * SIZE
    return " ".join(paths), width


def r(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


WORD, WORD_W = wordmark()


def write(out, name, view_w, view_h, body, title="Puffolio"):
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {r(view_w)} {view_h}">'
        f"<title>{title}</title>{body}</svg>\n"
    )
    (out / name).write_text(svg)


def logo(ink, drop, mono=False):
    mark = marks.mark_mono(ink) if mono else marks.mark_two_tone(ink, drop)
    word = f'<path fill="{ink}" transform="translate({64 + GAP} 0)" d="{WORD}"/>'
    return mark + word


LOGO_W = 64 + GAP + WORD_W + 2


def tile(c, scale, radius, small=False):
    """Dark tile with the paper P and the bright droplet: the sidebar mark on dark.

    A light P on a saturated square reads as a parking sign at 16 px (independent review R-12),
    so the icon keeps the two-tone mark. scale < 1 adds the padding an app icon needs."""
    offset = 32 * (1 - scale)
    return (
        f'<rect width="64" height="64" rx="{radius}" fill="{c["tile"]}"/>'
        f'<g transform="translate({r(offset)} {r(offset)}) scale({scale})">'
        f"{marks.mark_two_tone(c['paper'], c['drop_dark'], small)}</g>"
    )


write(out, "logo.svg", LOGO_W, 64, logo(c["ink"], c["drop"]))
write(out, "logo-dark.svg", LOGO_W, 64, logo(c["paper"], c["drop_dark"]))
write(out, "logo-mono.svg", LOGO_W, 64, logo("#000000", None, mono=True))
write(out, "mark.svg", 64, 64, marks.mark_two_tone(c["ink"], c["drop"]))
write(out, "mark-dark.svg", 64, 64, marks.mark_two_tone(c["paper"], c["drop_dark"]))
write(out, "mark-mono.svg", 64, 64, marks.mark_mono("#000000"))
# Browser tab: the P nearly fills the tile so it survives 16 px.
write(out, "favicon.svg", 64, 64, tile(c, 0.92, 14, small=True))
# App, Apple touch, Docker and Unraid icon: platform-style padding.
write(out, "icon.svg", 64, 64, tile(c, 0.74, 14))
# Maskable icon: full-bleed square, the P inside the 80 % safe zone.
write(out, "icon-maskable.svg", 64, 64, tile(c, 0.62, 0).replace('rx="0" ', ""))
print("wordmark width", r(WORD_W), "logo width", r(LOGO_W))
