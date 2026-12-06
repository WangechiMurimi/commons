#!/usr/bin/env python3
"""List the colours, fonts, font sizes and radii used across a Design canvas.

Usage: extract_tokens.py CANVAS_DIR [--json OUT]

Counts how often each value appears, so frequent values can become named tokens.
"""
import argparse, json, re
from collections import Counter
from pathlib import Path

PATTERNS = {
    "colors": r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)",
    "font_families": r"font-family:\s*([^;\"]+)",
    "font_sizes": r"font-size:\s*([\d.]+px)",
    "font_weights": r"font-weight:\s*(\d+)",
    "radii": r"border-radius:\s*([\d.]+px)",
    "gaps": r"\bgap:\s*([\d.]+px)",
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("canvas")
    ap.add_argument("--json")
    a = ap.parse_args()

    d = Path(a.canvas)
    r = d / "project" if (d / "project").is_dir() else d
    text = "\n".join(p.read_text() for p in sorted(r.glob("*.dc.html")))

    out = {}
    for key, pat in PATTERNS.items():
        vals = [v.strip().upper() if key == "colors" and v.startswith("#") else v.strip()
                for v in re.findall(pat, text)]
        out[key] = Counter(vals).most_common()

    for key, vals in out.items():
        print(f"{key}:")
        for v, c in vals:
            print(f"  {v}  ×{c}")

    if a.json:
        Path(a.json).write_text(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
