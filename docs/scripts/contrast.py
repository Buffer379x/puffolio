"""WCAG 2.2 contrast check for the Puffolio token pairs, both themes.

    python3 docs/scripts/contrast.py [tokens.css]

Text pairs need 4.5:1 (AA normal text). Non-text pairs (control borders, icons, meters,
focus) need 3:1 (WCAG 1.4.11). Exits non-zero when a pair fails.
"""
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parents[2]
args = sys.argv[1:]
src = pathlib.Path(args[0]) if args else root / "web/src/styles/tokens.css"
css = src.read_text()


def block(text, selector):
    """Hex custom properties of every rule whose selector list contains `selector`."""
    out = {}
    for m in re.finditer(r"([^{}]+)\{([^}]*)\}", text):
        sels = [x.strip() for x in re.sub(r"/\*.*?\*/", "", m.group(1), flags=re.S).split(",")]
        if selector in sels:
            for k, v in re.findall(r"--([\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*;", m.group(2)):
                out[k] = v
    return out


def theme(name):
    t = {}
    t.update(block(css, ":root"))
    t.update(block(css, f":root[data-theme='{name}']"))
    return t


def lum(h):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    rgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


TEXT = [
    ("text", "bg"), ("text", "surface"), ("text", "surface-2"), ("text", "surface-3"),
    ("text-2", "surface"), ("text-2", "surface-2"), ("text-muted", "bg"), ("text-muted", "surface"),
    ("text-muted", "surface-2"), ("text-on-accent", "accent"), ("text-on-accent", "accent-hover"),
    ("accent-text", "surface"), ("accent-text", "bg"), ("accent-text", "accent-soft"),
    ("success", "surface"), ("success", "success-soft"), ("warning", "surface"),
    ("warning", "warning-soft"), ("danger", "surface"), ("danger", "danger-soft"),
    ("info", "surface"), ("info", "info-soft"), ("text", "accent-soft"), ("text", "bg-bar"),
    ("text-muted", "bg-bar"),
]
UI = [
    ("control-border", "surface"), ("control-border", "bg"), ("focus", "surface"), ("focus", "bg"),
    ("rating", "surface"), ("favorite", "surface"), ("accent", "surface"),
    ("chart-single", "surface"), ("shelf-good", "surface"), ("shelf-fair", "surface"), ("shelf-low", "surface"),
    ("shelf-expired", "surface"), ("text-muted", "surface-3"),
]

failed = 0
for name in ("light", "dark"):
    t = theme(name)
    print(f"\n{name}")
    for pairs, need, kind in ((TEXT, 4.5, "text"), (UI, 3.0, "ui")):
        for fg, bg in pairs:
            if fg not in t or bg not in t:
                continue
            r = ratio(t[fg], t[bg])
            ok = r >= need
            failed += not ok
            flag = "ok  " if ok else "FAIL"
            print(f"  {flag} {kind:4} {fg:16} on {bg:14} {t[fg]} / {t[bg]}  {r:5.2f}:1 (>= {need})")
print("\nall pairs pass" if not failed else f"\n{failed} pair(s) fail")
sys.exit(1 if failed else 0)
