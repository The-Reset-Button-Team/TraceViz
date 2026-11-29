#!/usr/bin/env python
"""SessionStart hook: print branch, working-tree state, and contract reminders."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

FALLBACK_ROOT = Path(__file__).resolve().parents[2]
ROOT = FALLBACK_ROOT


def find_project_root(start: Path) -> Path | None:
    for parent in (start, *start.parents):
        if (parent / "pyproject.toml").exists() or (parent / ".git").exists():
            return parent
    return None


def git(*args: str) -> str:
    try:
        out = subprocess.run(
            ["git", *args], cwd=ROOT, capture_output=True, text=True, timeout=15
        )
        return out.stdout.strip()
    except Exception:
        return ""


def main() -> int:
    try:
        data = json.load(sys.stdin)
    except Exception:
        data = {}
    cwd = Path(data.get("cwd") or FALLBACK_ROOT)
    global ROOT
    ROOT = find_project_root(cwd) or FALLBACK_ROOT


    branch = git("rev-parse", "--abbrev-ref", "HEAD") or "unknown"
    status = git("status", "--short")
    dirty_setup = git(
        "status",
        "--short",
        "--",
        ".claude",
        "CLAUDE.md",
        "docs/vta-spec.md",
        "docs/DESIGN.md",
    )

    print("TraceViz session context")
    print(f"- branch: {branch}")
    print(f"- working tree: {'clean' if not status else 'dirty'}")
    if status:
        lines = status.splitlines()
        for line in lines[:20]:
            print(f"  {line}")
        if len(lines) > 20:
            print(f"  ... and {len(lines) - 20} more")
    if dirty_setup:
        print("- note: .claude/ or contract docs are uncommitted. Worktree subagents branch")
        print("  from the default branch and will NOT see these files until committed.")
    print("- contract: packages/core/src/schema.ts (Trace v1.0). Run: corepack pnpm test")
    return 0


if __name__ == "__main__":
    sys.exit(main())
