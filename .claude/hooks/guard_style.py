#!/usr/bin/env python
"""PostToolUse hook: enforce the anti-slop visual rules in apps/web.

Exit 2 feeds stderr back to Claude. Only checks files under apps/web/.
Rules: docs/DESIGN.md.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

FALLBACK_ROOT = Path(__file__).resolve().parents[2]
EDIT_TOOLS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
CHECK_SUFFIXES = {".ts", ".tsx", ".js", ".jsx", ".css", ".scss", ".html"}


def find_project_root(start: Path) -> Path | None:
    """Walk up to the repo root, so this works inside an isolated worktree too."""
    for parent in (start, *start.parents):
        if (parent / "pyproject.toml").exists() or (parent / ".git").exists():
            return parent
    return None

FORBIDDEN = [
    ("gradient", re.compile(r"\b(?:linear|radial|conic)-gradient\b", re.I)),
    ("glassmorphism (backdrop-filter)", re.compile(r"\bbackdrop-filter\b", re.I)),
    ("glow shadow", re.compile(r"box-shadow\s*:[^;\n]*\b0(?:px)?\s+0(?:px)?\s+\d", re.I)),
    ("emoji icon", re.compile("[\U0001F000-\U0001FAFF☀-➿]")),
]


def main() -> int:
    try:
        data = json.load(sys.stdin)
    except Exception:
        return 0

    if data.get("tool_name") not in EDIT_TOOLS:
        return 0

    tool_input = data.get("tool_input") or {}
    raw_path = tool_input.get("file_path") or tool_input.get("notebook_path") or ""
    if not raw_path:
        return 0

    path = Path(raw_path)
    if not path.is_absolute():
        path = FALLBACK_ROOT / path
    try:
        path = path.resolve()
    except OSError:
        return 0

    root = find_project_root(path.parent)
    if root is None:
        return 0
    try:
        rel = path.relative_to(root)
    except ValueError:
        return 0

    parts = rel.parts
    if len(parts) < 2 or parts[0] != "apps" or parts[1] != "web":
        return 0
    if path.suffix not in CHECK_SUFFIXES or not path.exists():
        return 0

    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return 0

    hits: list[str] = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        for label, pattern in FORBIDDEN:
            if pattern.search(line):
                hits.append(f"  line {lineno}: {label} -> {line.strip()[:120]}")

    if hits:
        print(
            f"Anti-slop check failed for {rel} (docs/DESIGN.md):\n"
            + "\n".join(hits)
            + "\nFix it or get an explicit design decision. This is a hard fail.",
            file=sys.stderr,
        )
        return 2

    return 0


if __name__ == "__main__":
    sys.exit(main())
