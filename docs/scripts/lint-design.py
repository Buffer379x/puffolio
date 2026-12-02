"""Design-system lint for the web frontend (docs/DESIGN_SYSTEM.md).

    python3 docs/scripts/lint-design.py [web/src]

Rules
 1. Color literals (#hex, rgb(), hsl()) only in tokens.css.
 2. font-size only through --text-* tokens (SVG text inside charts excepted: it sits in a
    scaled viewBox).
 3. z-index only through --z-* tokens; 1 and 2 are allowed for local stacking.
 4. !important only in base.css (reduced motion) and the .hide-phone utility.
 5. Page stylesheets (styles/pages/*.css) never start a rule with a shared component class;
    scoping it under a page class (.settings .panel) is fine.
 6. No inline style colors in TSX except tag/palette data passed as custom properties.
Exits non-zero on findings.
"""
import pathlib
import re
import sys

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / "web/src")
styles = root / "styles"
TOKEN_FILES = {"tokens.css"}
COMPONENTS = [
    "btn", "icon", "field", "input", "select", "textarea", "check", "switch", "segmented", "tabs", "chip",
    "tag", "tag-toggle", "badge", "stars", "rating-input", "meter", "avatar", "kbd", "panel", "page-header",
    "stat", "table", "table-wrap", "menu", "tooltip", "dialog", "drawer", "toast", "skeleton", "empty", "notice",
    "pagination", "liquid-image", "liquid-card", "photo-btn", "fav-mark", "facts", "swatch", "palette", "chart",
    "legend", "bar-list", "stack-bar", "donut", "columns",
]
findings = []


def strip_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


for f in sorted(styles.rglob("*.css")):
    css = strip_comments(f.read_text())
    lines = css.split("\n")
    for n, line in enumerate(lines, 1):
        if f.name not in TOKEN_FILES and re.search(r"#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(", line):
            if not re.search(r"rgb\(0 0 0 / 0\.\d+\)", line):  # neutral shadow alpha is allowed
                findings.append((f.name, n, "color literal", line.strip()))
        m = re.search(r"font-size:\s*([^;]+);", line)
        if m and "var(--text" not in m.group(1) and f.name not in TOKEN_FILES and "inherit" not in m.group(1):
            if not re.search(r"\.(donut__|chart__axis)", "\n".join(lines[max(0, n - 6) : n])):
                findings.append((f.name, n, "font-size literal", line.strip()))
        m = re.search(r"z-index:\s*([^;]+);", line)
        if m and "var(--z" not in m.group(1) and m.group(1).strip() not in ("1", "2") and "calc(var(--z" not in m.group(1):
            findings.append((f.name, n, "z-index literal", line.strip()))
        if "!important" in line and f.name != "base.css" and "hide-phone" not in "\n".join(lines[max(0, n - 4) : n]):
            findings.append((f.name, n, "!important", line.strip()))
    if f.parent.name == "pages":
        for m in re.finditer(r"(^|\})\s*([^{}@]+)\{", css):
            for sel in m.group(2).split(","):
                sel = sel.strip()
                first = re.match(r"\.([a-z0-9-]+)", sel)
                if first and first.group(1) in COMPONENTS:
                    line = css[: m.start(2)].count("\n") + 1
                    findings.append((f.name, line, "page restyles component", sel))

for f in sorted(root.rglob("*.tsx")):
    for n, line in enumerate(f.read_text().split("\n"), 1):
        for m in re.finditer(r"style=\{\{([^}]*)\}\}", line):
            if re.search(r"#[0-9a-fA-F]{3,8}\b|rgba?\(", m.group(1)):
                findings.append((str(f.relative_to(root)), n, "inline color", m.group(1).strip()[:80]))

for name, n, kind, text in findings:
    print(f"{name}:{n}: {kind}: {text}")
print(f"\n{len(findings)} finding(s)" if findings else "design lint: no findings")
sys.exit(1 if findings else 0)
