"""Geometry for the Puffolio mark candidates, on a 64 x 64 grid.

The droplet is the existing Puffolio symbol. Candidate A keeps it as the counter of a
lowercase-free "P", so the letter and the liquid read as one shape. All outlines are
computed here, so the SVGs stay exact and the same in every asset.
"""
import math


def droplet(cx, cy, r, h, steps=0):
    """Droplet pointing up: circle (cx, cy, r) with a tip h above the centre.

    The sides are straight tangents from the tip to the circle, then the circle arc.
    Returns an SVG path (clockwise)."""
    a = math.asin(r / h)  # angle between the axis and a tangent line
    # tangent points on the circle
    px = r * math.cos(a)
    py = r * math.sin(a)
    tip = (cx, cy - h)
    right = (cx + px, cy - py)
    left = (cx - px, cy - py)
    f = lambda v: f"{v:.3f}".rstrip("0").rstrip(".")
    return (
        f"M{f(tip[0])} {f(tip[1])}"
        f"L{f(right[0])} {f(right[1])}"
        f"A{f(r)} {f(r)} 0 1 1 {f(left[0])} {f(left[1])}Z"
    )


def soft_droplet(cx, cy, r, h):
    """Droplet with curved shoulders: quadratic curves from the tip to the circle."""
    a = math.asin(r / h)
    px = r * math.cos(a)
    py = r * math.sin(a)
    f = lambda v: f"{v:.3f}".rstrip("0").rstrip(".")
    tip_y = cy - h
    # control points pull the shoulders outwards so the tip stays sharp but the sides bulge
    c = 0.55
    rx, ry = cx + px, cy - py
    lx, ly = cx - px, cy - py
    crx = cx + px * c
    cry = tip_y + (ry - tip_y) * 0.35
    clx = cx - px * c
    return (
        f"M{f(cx)} {f(tip_y)}"
        f"Q{f(crx)} {f(cry)} {f(rx)} {f(ry)}"
        f"A{f(r)} {f(r)} 0 1 1 {f(lx)} {f(ly)}"
        f"Q{f(clx)} {f(cry)} {f(cx)} {f(tip_y)}Z"
    )


def p_letter(stem_x0=12.5, stem_w=12.5, top=7, bottom=57, bowl_r=20, bowl_cx=None, corner=3.5):
    """Outer contour of the P: stem plus a bowl closed by a half circle on the right."""
    x0 = stem_x0
    x1 = stem_x0 + stem_w
    cx = bowl_cx if bowl_cx is not None else x1 + 10
    bowl_bottom = top + 2 * bowl_r
    f = lambda v: f"{v:.3f}".rstrip("0").rstrip(".")
    k = corner
    return (
        f"M{f(x0 + k)} {f(top)}"
        f"H{f(cx)}"
        f"A{f(bowl_r)} {f(bowl_r)} 0 0 1 {f(cx)} {f(bowl_bottom)}"
        f"H{f(x1)}"
        f"V{f(bottom - k)}"
        f"Q{f(x1)} {f(bottom)} {f(x1 - k)} {f(bottom)}"
        f"H{f(x0 + k)}"
        f"Q{f(x0)} {f(bottom)} {f(x0)} {f(bottom - k)}"
        f"V{f(top + k)}"
        f"Q{f(x0)} {f(top)} {f(x0 + k)} {f(top)}Z"
    )


# The chosen geometry. Stem 12.5, bowl radius 20, so the right stroke, the top stroke and
# the bottom stroke around the droplet are all close to the stem width.
P_OUTER = p_letter()
P_DROP = soft_droplet(cx=40, cy=30.5, r=6.75, h=14.5)


# For 16-32 px the droplet is drawn larger, so it stays a droplet and not a speck.
P_DROP_SMALL = soft_droplet(cx=40, cy=30, r=8.1, h=16.5)


def inset_droplet(cx, cy, r, h, gap):
    """The same droplet shrunk by `gap` on every side (same tip angle), for the coloured fill."""
    s = r / h  # sin of the half tip angle
    return soft_droplet(cx, cy, r - gap, h - gap / s)


# The P keeps the approved droplet-shaped hole; the coloured drop sits inside it with a gap.
# The gap shows the background, so the drop separates from the P by lightness, not hue alone:
# lime on a light P was 1.17:1 (independent review C-07); lime against the dark gap is 14:1.
P_DROP_FILL = inset_droplet(cx=40, cy=30.5, r=6.75, h=14.5, gap=1.5)
P_DROP_SMALL_FILL = inset_droplet(cx=40, cy=30, r=8.1, h=16.5, gap=2.1)


def mark_two_tone(ink, drop, small=False):
    hole = P_DROP_SMALL if small else P_DROP
    fill = P_DROP_SMALL_FILL if small else P_DROP_FILL
    return (
        f'<path fill="{ink}" fill-rule="evenodd" d="{P_OUTER}{hole}"/>'
        f'<path fill="{drop}" d="{fill}"/>'
    )


def mark_mono(ink):
    return f'<path fill="{ink}" fill-rule="evenodd" d="{P_OUTER}{P_DROP}"/>'


# Candidate B: the current droplet, redrawn with the same soft shoulders (evolution only).
B_OUTER = soft_droplet(cx=32, cy=38, r=19, h=33)
B_INNER = soft_droplet(cx=33.5, cy=43, r=8, h=15)


def mark_b(ink):
    return f'<path fill="{ink}" fill-rule="evenodd" d="{B_OUTER}{B_INNER}"/>'
