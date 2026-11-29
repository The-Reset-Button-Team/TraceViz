#!/usr/bin/env python
"""End-to-end VTA trace checker.

Pipeline: JSON parse -> JSON Schema -> Pydantic -> replay -> final_state -> summary.

Usage:
    python .claude/scripts/vta_check.py tests/fixtures/bubble_sort.json
    python .claude/scripts/vta_check.py trace.json --up-to 7
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "packages"))
sys.path.insert(0, str(ROOT))

import jsonschema  # noqa: E402
from pydantic import ValidationError  # noqa: E402

from vta import ReplayError, VTATrace, load_vta_schema, replay_trace  # noqa: E402

EVENT_ID_RE = re.compile(r"^ev_\d{4,}$")


def _short(exc: Exception, limit: int = 1200) -> str:
    text = str(exc)
    return text if len(text) <= limit else text[:limit] + " ..."


def _load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def check(path: Path) -> list[str]:
    """Return a list of errors; empty means the trace is valid."""
    errors: list[str] = []

    try:
        raw = _load(path)
    except Exception as exc:  # noqa: BLE001 - report any parse failure
        return [f"JSON: {_short(exc)}"]

    if not isinstance(raw, dict):
        return ["JSON: top level must be an object"]

    version = raw.get("vta_version", "1.0")
    try:
        schema = load_vta_schema(version)
        jsonschema.Draft202012Validator(schema).validate(raw)
    except Exception as exc:  # noqa: BLE001 - schema or validation failure
        errors.append(f"JSON Schema: {_short(exc)}")

    try:
        VTATrace.model_validate(raw)
    except ValidationError as exc:
        errors.append(f"Pydantic: {_short(exc)}")

    events = raw.get("events", [])
    if isinstance(events, list):
        ids = [e.get("event_id") for e in events if isinstance(e, dict)]
        duplicates = sorted({i for i in ids if ids.count(i) > 1}, key=str)
        if duplicates:
            errors.append(f"event_id: duplicate values {duplicates}")
        for idx, event_id in enumerate(ids):
            if isinstance(event_id, str) and not EVENT_ID_RE.match(event_id):
                print(
                    f"warning: event {idx} has non-standard event_id {event_id!r} "
                    "(expected ev_0000)",
                    file=sys.stderr,
                )

    if errors:
        return errors

    try:
        actual_final = replay_trace(raw)
    except ReplayError as exc:
        return [f"Replay: {_short(exc)}"]

    declared_final = raw.get("final_state")
    if actual_final != declared_final:
        errors.append("final_state: replay result does not match declared final_state")
        errors.append(f"  declared: {json.dumps(declared_final, sort_keys=True)[:800]}")
        errors.append(f"  replayed: {json.dumps(actual_final, sort_keys=True)[:800]}")

    summary = raw.get("summary", {})
    if isinstance(summary, dict):
        if summary.get("event_count") != len(events):
            errors.append(
                f"summary.event_count: {summary.get('event_count')!r} "
                f"!= len(events) {len(events)}"
            )

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Check VTA traces end to end.")
    parser.add_argument("paths", nargs="+", help="trace JSON file(s)")
    parser.add_argument(
        "--up-to",
        type=int,
        default=None,
        metavar="SEQ",
        help="replay through seq and print the state instead of full validation",
    )
    args = parser.parse_args()

    exit_code = 0
    for raw_path in args.paths:
        path = Path(raw_path)
        if not path.is_absolute():
            path = Path.cwd() / path

        if not path.exists():
            print(f"FAIL {raw_path}: file not found")
            exit_code = 1
            continue

        if args.up_to is not None:
            try:
                state = replay_trace(_load(path), up_to_seq=args.up_to)
                print(f"OK {raw_path}: state after seq {args.up_to}")
                print(json.dumps(state, indent=2, sort_keys=True))
            except Exception as exc:  # noqa: BLE001 - debug helper
                print(f"FAIL {raw_path}: {_short(exc)}")
                exit_code = 1
            continue

        errors = check(path)
        if errors:
            exit_code = 1
            print(f"FAIL {raw_path}")
            for error in errors:
                print(f"  - {error}")
        else:
            event_count = len(_load(path).get("events", []))
            print(
                f"OK {raw_path}: schema, model, replay, final_state, summary "
                f"({event_count} events)"
            )

    return exit_code


if __name__ == "__main__":
    sys.exit(main())
