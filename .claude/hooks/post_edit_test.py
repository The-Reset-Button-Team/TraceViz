#!/usr/bin/env python
"""PostToolUse hook: fast TypeScript typecheck after TS edits (pytest fallback).

Exit 2 feeds stderr back to Claude (the edit already happened).
Set TRACEVIZ_SKIP_HOOK_TESTS=1 to disable during bulk refactors.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

FALLBACK_ROOT = Path(__file__).resolve().parents[2]
EDIT_TOOLS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
TS_SUFFIXES = {".ts", ".tsx"}


def find_project_root(start: Path) -> Path | None:
    """Walk up to the repo root, so this works inside an isolated worktree too."""
    for parent in (start, *start.parents):
        if (
            (parent / "package.json").exists()
            or (parent / "pyproject.toml").exists()
            or (parent / ".git").exists()
        ):
            return parent
    return None


def ts_config_for(root: Path, relative: Path) -> Path:
    parts = relative.parts
    if len(parts) >= 2:
        candidate = root / parts[0] / parts[1] / "tsconfig.json"
        if candidate.exists():
            return candidate
    return root / "tsconfig.json"


def run_typecheck(root: Path, relative: Path) -> int:
    tsc = root / "node_modules" / "typescript" / "bin" / "tsc"
    config = ts_config_for(root, relative)
    if not tsc.exists() or not config.exists():
        return 0
    try:
        result = subprocess.run(
            ["node", str(tsc), "--noEmit", "-p", str(config)],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=120,
        )
    except subprocess.TimeoutExpired:
        print(f"typecheck timed out after editing {relative}", file=sys.stderr)
        return 2
    if result.returncode == 0:
        return 0
    output = (result.stdout + "\n" + result.stderr).strip()
    if len(output) > 6000:
        output = output[-6000:]
    print(f"typecheck failed after editing {relative}:\n{output}", file=sys.stderr)
    return 2


def run_pytest(root: Path, relative: Path, parts: tuple[str, ...]) -> int:
    targets = ["tests"]
    if len(parts) >= 2 and parts[0] == "apps" and parts[1] == "api":
        api_tests = root / "apps" / "api" / "tests"
        if api_tests.exists():
            targets = ["apps/api/tests"]
    if not (root / targets[0]).exists():
        return 0
    try:
        result = subprocess.run(
            [sys.executable, "-m", "pytest", "-q", "--maxfail=1", *targets],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=180,
        )
    except subprocess.TimeoutExpired:
        print(f"pytest timed out after editing {relative}", file=sys.stderr)
        return 2
    if result.returncode == 0:
        return 0
    output = (result.stdout + "\n" + result.stderr).strip()
    if len(output) > 6000:
        output = output[-6000:]
    print(f"pytest failed after editing {relative}:\n{output}", file=sys.stderr)
    return 2


def main() -> int:
    if os.environ.get("TRACEVIZ_SKIP_HOOK_TESTS") == "1":
        return 0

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
        relative = path.relative_to(root)
    except ValueError:
        return 0

    parts = relative.parts
    if not parts or parts[0] not in {"packages", "apps", "tests"}:
        return 0

    if path.suffix in TS_SUFFIXES:
        return run_typecheck(root, relative)
    if path.suffix == ".py":
        return run_pytest(root, relative, parts)
    return 0


if __name__ == "__main__":
    sys.exit(main())
