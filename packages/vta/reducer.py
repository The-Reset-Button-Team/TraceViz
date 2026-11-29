"""Deterministic VTA event reducer and state reconstruction."""

from __future__ import annotations

import copy
from collections.abc import Callable
from typing import Any

from pydantic import BaseModel


class ReplayError(ValueError):
    """Raised when an event cannot be legally applied to the current state."""


def _as_dict(obj: dict[str, Any] | BaseModel) -> dict[str, Any]:
    if isinstance(obj, BaseModel):
        return obj.model_dump()
    return obj


def _require_array(state: dict[str, Any], ctx: str) -> list[Any]:
    arr = state.get("array")
    if not isinstance(arr, list):
        raise ReplayError(f"{ctx}: state must contain an 'array' list")
    return arr


def _check_index(arr: list[Any], idx: int, ctx: str) -> None:
    if not isinstance(idx, int) or idx < 0 or idx >= len(arr):
        raise ReplayError(f"{ctx}: index {idx!r} out of bounds for array of length {len(arr)}")


def _reduce_compare(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    arr = _require_array(state, ctx)
    i, j = p["i"], p["j"]
    _check_index(arr, i, ctx)
    _check_index(arr, j, ctx)
    if arr[i] != p["left"] or arr[j] != p["right"]:
        raise ReplayError(
            f"{ctx}: compare mismatch — state has ({arr[i]!r}, {arr[j]!r}), "
            f"event declares ({p['left']!r}, {p['right']!r})"
        )


def _reduce_swap(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    arr = _require_array(state, ctx)
    i, j = p["i"], p["j"]
    _check_index(arr, i, ctx)
    _check_index(arr, j, ctx)
    if [arr[i], arr[j]] != list(p["before"]):
        raise ReplayError(
            f"{ctx}: swap pre-state mismatch — state has {[arr[i], arr[j]]!r}, "
            f"event declares {list(p['before'])!r}"
        )
    arr[i], arr[j] = arr[j], arr[i]
    if [arr[i], arr[j]] != list(p["after"]):
        raise ReplayError(
            f"{ctx}: swap post-state mismatch — state has {[arr[i], arr[j]]!r}, "
            f"event declares {list(p['after'])!r}"
        )


def _reduce_write(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    arr = _require_array(state, ctx)
    idx = p["index"]
    _check_index(arr, idx, ctx)
    if arr[idx] != p["old_value"]:
        raise ReplayError(
            f"{ctx}: write pre-state mismatch — index {idx} has {arr[idx]!r}, "
            f"event declares {p['old_value']!r}"
        )
    arr[idx] = p["new_value"]


def _reduce_visit_node(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    visited = state.setdefault("visited", [])
    if not isinstance(visited, list):
        raise ReplayError(f"{ctx}: state['visited'] must be a list")
    visited.append(p["node_id"])


def _reduce_add_edge(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    edges = state.setdefault("edges", [])
    if not isinstance(edges, list):
        raise ReplayError(f"{ctx}: state['edges'] must be a list")
    edges.append(
        {
            "edge_id": p["edge_id"],
            "source": p["source"],
            "target": p["target"],
        }
    )


def _reduce_enqueue(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    queues = state.setdefault("queues", {})
    if not isinstance(queues, dict):
        raise ReplayError(f"{ctx}: state['queues'] must be a dict")
    q = queues.setdefault(p["queue_id"], [])
    if not isinstance(q, list):
        raise ReplayError(f"{ctx}: queue {p['queue_id']!r} must be a list")
    q.append(p["value"])


def _reduce_dequeue(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    queues = state.get("queues")
    if not isinstance(queues, dict) or p["queue_id"] not in queues:
        raise ReplayError(f"{ctx}: queue {p['queue_id']!r} does not exist")
    q = queues[p["queue_id"]]
    if not isinstance(q, list) or not q:
        raise ReplayError(f"{ctx}: cannot dequeue from empty queue {p['queue_id']!r}")
    val = q.pop(0)
    if val != p["value"]:
        raise ReplayError(
            f"{ctx}: dequeue mismatch — front was {val!r}, event declares {p['value']!r}"
        )


def _reduce_push(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    stacks = state.setdefault("stacks", {})
    if not isinstance(stacks, dict):
        raise ReplayError(f"{ctx}: state['stacks'] must be a dict")
    s = stacks.setdefault(p["stack_id"], [])
    if not isinstance(s, list):
        raise ReplayError(f"{ctx}: stack {p['stack_id']!r} must be a list")
    s.append(p["value"])


def _reduce_pop(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    stacks = state.get("stacks")
    if not isinstance(stacks, dict) or p["stack_id"] not in stacks:
        raise ReplayError(f"{ctx}: stack {p['stack_id']!r} does not exist")
    s = stacks[p["stack_id"]]
    if not isinstance(s, list) or not s:
        raise ReplayError(f"{ctx}: cannot pop from empty stack {p['stack_id']!r}")
    val = s.pop()
    if val != p["value"]:
        raise ReplayError(
            f"{ctx}: pop mismatch — top was {val!r}, event declares {p['value']!r}"
        )


def _reduce_checkpoint(state: dict[str, Any], p: dict[str, Any], ctx: str) -> None:
    snapshot = p.get("state")
    if snapshot is not None and snapshot != state:
        raise ReplayError(f"{ctx}: checkpoint snapshot {p['snapshot_id']!r} does not match state")


_REDUCERS: dict[str, Callable[[dict[str, Any], dict[str, Any], str], None]] = {
    "compare": _reduce_compare,
    "swap": _reduce_swap,
    "write": _reduce_write,
    "visit_node": _reduce_visit_node,
    "add_edge": _reduce_add_edge,
    "enqueue": _reduce_enqueue,
    "dequeue": _reduce_dequeue,
    "push": _reduce_push,
    "pop": _reduce_pop,
    "checkpoint": _reduce_checkpoint,
}


def apply_event(state: dict[str, Any], event: dict[str, Any] | BaseModel) -> dict[str, Any]:
    """Return a new state produced by applying *event* to *state* without mutating *state*."""
    ev = _as_dict(event)
    kind = ev.get("type")
    seq = ev.get("seq", "?")
    event_id = ev.get("event_id", "?")
    ctx = f"event seq={seq} ({event_id}, type={kind!r})"

    reducer = _REDUCERS.get(kind)  # type: ignore[arg-type]
    if reducer is None:
        raise ReplayError(f"{ctx}: unsupported event type")

    next_state = copy.deepcopy(state)
    reducer(next_state, ev.get("payload", {}), ctx)
    return next_state


def replay_trace(
    trace: dict[str, Any] | BaseModel,
    *,
    up_to_seq: int | None = None,
) -> dict[str, Any]:
    """Replay events from *initial_state* up to *up_to_seq* (inclusive) or the end."""
    t = _as_dict(trace)
    state = copy.deepcopy(t["initial_state"])
    events = t["events"]

    for expected_seq, event in enumerate(events):
        ev = _as_dict(event)
        if ev.get("seq") != expected_seq:
            raise ReplayError(
                f"Non-contiguous event sequence at index {expected_seq}: got seq={ev.get('seq')!r}"
            )
        if up_to_seq is not None and expected_seq > up_to_seq:
            break
        state = apply_event(state, ev)

    return state
