from __future__ import annotations

import copy
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from renderer.canon import canonical_json, sha256_hex  # noqa: E402
from renderer.config import Settings  # noqa: E402


def scene_for(template: str) -> dict:
    if template == "LinkedList":
        return {
            "kind": "LinkedList",
            "head": "a",
            "nodes": [
                {"id": "a", "value": 3, "next": "b", "unreachable": False, "state": "idle"},
                {"id": "b", "value": 1, "next": "c", "unreachable": False, "state": "idle"},
                {"id": "c", "value": 2, "next": None, "unreachable": False, "state": "idle"},
            ],
        }
    if template == "StackQueue":
        return {
            "kind": "StackQueue",
            "mode": "stack",
            "items": [
                {"id": "s0", "value": 3, "state": "idle"},
                {"id": "s1", "value": 1, "state": "active"},
            ],
        }
    if template == "Graph":
        return {
            "kind": "Graph",
            "nodes": [
                {"id": "a", "label": "a", "state": "idle"},
                {"id": "b", "label": "b", "state": "visit"},
                {"id": "c", "label": "c", "state": "idle"},
            ],
            "edges": [
                {"from": "a", "to": "b", "state": "idle"},
                {"from": "b", "to": "c", "state": "idle"},
                {"from": "a", "to": "c", "state": "idle"},
            ],
        }
    if template == "Scheduler":
        return {
            "kind": "Scheduler",
            "time": 4,
            "quantum": 2,
            "processes": [
                {
                    "id": 1,
                    "arrival": 0,
                    "burst": 4,
                    "remaining": 2,
                    "phase": "ready",
                    "state": "idle",
                },
                {
                    "id": 2,
                    "arrival": 1,
                    "burst": 3,
                    "remaining": 1,
                    "phase": "running",
                    "state": "active",
                },
            ],
            "ready": [1],
            "current": 2,
            "gantt": [
                {"id": "g0", "pid": 1, "start": 0, "end": 2, "state": "sorted"},
                {"id": "g1", "pid": 2, "start": 2, "end": 3, "state": "active"},
            ],
            "completed": [],
            "makespan": 3,
        }
    if template == "Paging":
        return {
            "kind": "Paging",
            "frames": [
                {"index": 0, "page": 1, "state": "idle"},
                {"index": 1, "page": 2, "state": "active"},
                {"index": 2, "page": None, "state": "idle"},
            ],
            "references": [1, 2, 3],
            "cursor": 2,
            "hits": 1,
            "faults": 1,
            "lastPage": 2,
            "evicted": None,
            "lastFrame": None,
        }
    if template == "BTree":
        return {
            "kind": "BTree",
            "root": 2,
            "nodes": [
                {"id": 0, "keys": [10, 20], "children": [], "leaf": True, "state": "visit", "activeKey": 1},
                {"id": 1, "keys": [30], "children": [], "leaf": True, "state": "idle", "activeKey": None},
                {"id": 2, "keys": [30], "children": [0, 1], "leaf": False, "state": "active", "activeKey": None},
            ],
            "edges": [
                {"from": 2, "to": 0, "state": "visit"},
                {"from": 2, "to": 1, "state": "idle"},
            ],
            "activeNode": 2,
            "activeKey": None,
            "activeChild": 0,
            "foundKey": None,
            "target": 20,
            "lastInserted": None,
            "lastSplit": None,
            "visited": [2, 0],
        }
    if template == "Transactions":
        return {
            "kind": "Transactions",
            "variables": [
                {"index": 0, "name": "x", "value": 11, "lockedBy": 1},
                {"index": 1, "name": "y", "value": 20, "lockedBy": None},
            ],
            "transactions": [
                {"id": 1, "status": "committed", "reads": 1, "writes": 1, "locks": []},
                {"id": 2, "status": "active", "reads": 1, "writes": 0, "locks": [0]},
            ],
            "active": 2,
            "schedule": [
                {"txn": 1, "op": "read", "variable": 0, "value": 10},
                {"txn": 1, "op": "write", "variable": 0, "value": 11},
                {"txn": 2, "op": "read", "variable": 0, "value": 11},
            ],
            "conflicts": [{"from": 1, "to": 2, "variable": 0}],
            "serializable": True,
            "lastOp": {"txn": 2, "op": "read", "variable": 0, "value": 11},
        }
    return {
        "kind": "ArrayRow",
        "items": [
            {"index": index, "value": value, "state": "idle"}
            for index, value in enumerate([3, 1, 2, 4])
        ],
        "pointers": [
            {"id": "ptr:i", "label": "i", "index": 1, "state": "active"}
        ],
    }


CHANGED = {
    "ArrayRow": "cell:1",
    "LinkedList": "node:b",
    "StackQueue": "item:s1",
    "Graph": "node:b",
    "Scheduler": "process:2",
    "Paging": "frame:1",
    "BTree": "node:0",
    "Transactions": "txn:2",
}

EVENT = {
    "ArrayRow": "compare",
    "LinkedList": "set_next",
    "StackQueue": "push",
    "Graph": "visit",
    "Scheduler": "write",
    "Paging": "read",
    "BTree": "compare",
    "Transactions": "read",
}

RECIPE = {
    "ArrayRow": "lift",
    "LinkedList": "reassign",
    "StackQueue": "shift",
    "Graph": "pulse",
    "Scheduler": "pulse",
    "Paging": "lift",
    "BTree": "lift",
    "Transactions": "lift",
}


def script_for(
    template: str = "ArrayRow",
    frame_count: int = 4,
    width: int = 320,
    height: int = 180,
    theme: str = "light",
    validation_ok: bool = True,
    label: str | None = None,
    recipe_kind: str | None = None,
    start_seq: int = 0,
) -> dict:
    frames = []
    for index in range(frame_count):
        scene = scene_for(template)
        # Vary one presentation state without touching algorithm semantics.
        if template == "ArrayRow":
            scene["items"][index % len(scene["items"])]["state"] = "active"
        frames.append(
            {
                "seq": start_seq + index,
                "startMs": index * 100,
                "durationMs": 100,
                "scene": scene,
                "event": {"type": EVENT[template], "payload": {"i": index}},
                "recipe": {
                    "kind": recipe_kind or RECIPE[template],
                    "durationMs": 220,
                    "easing": "cubic-bezier(0.2, 0, 0, 1)",
                },
                "narration": f"step {index}: {EVENT[template]}",
                "changedIds": [CHANGED[template]],
                "stateHash": sha256_hex(f"{template}:{index}"),
            }
        )
    return {
        "schemaVersion": "cinema/v1",
        "rendererVersion": "renderer/test",
        "layoutVersion": "layout/v1",
        "recipesHash": "b" * 64,
        "theme": theme,
        "canvas": {"width": width, "height": height, "fps": 30},
        "provenance": {
            "runId": f"run-{template.lower()}",
            "packId": "test-pack",
            "template": template,
            "label": label or ("Reference" if validation_ok else "Fails: divergence @ step 2"),
            "validationOk": validation_ok,
            "authoritative": "svg",
        },
        "frames": frames,
    }


def key_for(script: dict) -> str:
    return sha256_hex(canonical_json(script) + "|test-key")


@pytest.fixture
def make_script():
    return copy.deepcopy(script_for)


@pytest.fixture
def key_for_script():
    return key_for


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(
        cache_dir=tmp_path / "cache",
        cache_gb=1.0,
        cache_ttl_seconds=3_600,
        workers=1,
        renderer="pillow",
        encoder="libx264",
        gpu=False,
        fps=30,
        title_ms=1_500,
    )


@pytest.fixture
def client(settings: Settings):
    from fastapi.testclient import TestClient

    from renderer.app import create_app

    app = create_app(settings)
    with TestClient(app) as test_client:
        yield test_client
