#!/usr/bin/env python
"""Stop hook: refuse to finish while the test suite is failing."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

FALLBACK_ROOT = Path(__file__).resolve().parents[2]


def find_project_root(start: Path) -> Path | None:
    for parent in (start, *start.parents):
        if (
            (parent / "package.json").exists()
            or (parent / "pyproject.toml").exists()
            or (parent / ".git").exists()
        ):
            return parent
    return None


def main() -> int:
    if os.environ.get("TRACEVIZ_SKIP_HOOK_TESTS") == "1":
        return 0

    try:
        data = json.load(sys.stdin)
    except Exception:
        data = {}

    # Avoid a stop-hook loop: if this stop was already forced by the hook, let it go.
    if data.get("stop_hook_active"):
        return 0

    cwd = Path(data.get("cwd") or FALLBACK_ROOT)
    root = find_project_root(cwd) or FALLBACK_ROOT

    vitest = root / "node_modules" / "vitest" / "vitest.mjs"
    if vitest.exists():
        command = ["node", str(vitest), "run"]
    elif (root / "tests").exists():
        command = [sys.executable, "-m", "pytest", "-q"]
    else:
        return 0

    try:
        result = subprocess.run(
            command,
            cwd=root,
            capture_output=True,
            text=True,
            timeout=300,
        )
    except subprocess.TimeoutExpired:
        print("tests timed out in the Stop hook", file=sys.stderr)
        return 2

    if result.returncode == 0:
        return 0

    output = (result.stdout + "\n" + result.stderr).strip()
    if len(output) > 4000:
        output = output[-4000:]
    print(
        "Tests are failing. Fix them before finishing, or report the failure honestly:\n"
        + output,
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    sys.exit(main())
