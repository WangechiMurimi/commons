#!/usr/bin/env python3
"""Compare a fresh copy of a Design canvas with the repo snapshot.

Usage: diff_canvas.py FRESH_DIR SNAPSHOT_DIR [--json OUT]

Both directories hold canvas.json and *.dc.html files (directly or under project/).
Prints a readable report; with --json also writes a machine-readable one.
"""
import argparse, difflib, hashlib, json, re, sys
from pathlib import Path


def root(d: Path) -> Path:
    return d / "project" if (d / "project" / "canvas.json").exists() else d


def load(d: Path):
    if not d.exists():
        return {}, {}
    r = root(d)
    canvas = {}
    if (r / "canvas.json").exists():
        canvas = json.loads((r / "canvas.json").read_text(encoding="utf-8"))
    screens = {p.name: p.read_text(encoding="utf-8") for p in sorted(r.glob("*.dc.html"))}
    return canvas, screens


def normalise(html: str) -> list:
    """Split markup so diffs show one tag or style property per line."""
    html = re.sub(r">\s*<", ">\n<", html)
    html = re.sub(r";\s*", ";\n  ", html)
    return [line.rstrip() for line in html.splitlines() if line.strip()]


def h(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()[:12]


def main():
    # Windows consoles default to cp1252, which garbles non-ASCII text such as × and curly quotes.
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("fresh")
    ap.add_argument("snapshot")
    ap.add_argument("--json")
    a = ap.parse_args()

    fc, fs = load(Path(a.fresh))
    sc, ss = load(Path(a.snapshot))
    if not fs:
        sys.exit(f"No .dc.html screens found in {a.fresh}")

    added = sorted(set(fs) - set(ss))
    removed = sorted(set(ss) - set(fs))
    changed = sorted(n for n in set(fs) & set(ss) if h(fs[n]) != h(ss[n]))

    fb, sb = fc.get("boards", {}), sc.get("boards", {})
    retitled = {n: [sb[n].get("title"), fb[n].get("title")]
                for n in set(fb) & set(sb) if sb[n].get("title") != fb[n].get("title")}
    reordered = fc.get("order") != sc.get("order") and bool(sc)

    diffs = {n: "\n".join(difflib.unified_diff(
        normalise(ss[n]), normalise(fs[n]), f"snapshot/{n}", f"fresh/{n}", lineterm="", n=2))
        for n in changed}

    report = {
        "first_sync": not ss,
        "added": added, "removed": removed, "changed": changed,
        "retitled": retitled, "reordered": reordered,
        "order": fc.get("order", sorted(fs)),
        "titles": {n: fb.get(n, {}).get("title") for n in fs},
        "diffs": diffs,
    }
    report["has_changes"] = bool(added or removed or changed or retitled or reordered)

    if report["first_sync"]:
        print(f"First sync: {len(added)} screens")
    print(f"Added:     {', '.join(added) or '-'}")
    print(f"Removed:   {', '.join(removed) or '-'}")
    print(f"Changed:   {', '.join(changed) or '-'}")
    for n, (old, new) in retitled.items():
        print(f"Retitled:  {n}: {old!r} -> {new!r}")
    print(f"Reordered: {'yes' if reordered else 'no'}")
    for n, d in diffs.items():
        print(f"\n===== {n} =====\n{d}")
    if not report["has_changes"]:
        print("\nNo design changes since the last sync.")

    if a.json:
        Path(a.json).write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
