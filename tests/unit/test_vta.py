"""Unit tests for VTA v1.0 schema, versioning, Pydantic models, and reducer."""

from __future__ import annotations

import copy
import jsonschema
import pytest
from pydantic import ValidationError

from vta import (
    CURRENT_VTA_VERSION,
    ReplayError,
    UnsupportedVTAVersionError,
    VTATrace,
    apply_event,
    assert_supported_version,
    is_supported_version,
    load_vta_schema,
    replay_trace,
)


def _sample_trace() -> dict:
    return {
        "vta_version": "1.0",
        "trace_id": "tr_test_001",
        "domain": "dsa",
        "algorithm": "bubble_sort",
        "simulator_version": "0.1.0",
        "input": {"array": [5, 2, 4]},
        "initial_state": {"array": [5, 2, 4]},
        "events": [
            {
                "seq": 0,
                "event_id": "ev_0000",
                "type": "compare",
                "payload": {"i": 0, "j": 1, "left": 5, "right": 2},
                "source_ref": {"line": 4},
            },
            {
                "seq": 1,
                "event_id": "ev_0001",
                "type": "swap",
                "payload": {"i": 0, "j": 1, "before": [5, 2], "after": [2, 5]},
            },
            {
                "seq": 2,
                "event_id": "ev_0002",
                "type": "compare",
                "payload": {"i": 1, "j": 2, "left": 5, "right": 4},
            },
            {
                "seq": 3,
                "event_id": "ev_0003",
                "type": "swap",
                "payload": {"i": 1, "j": 2, "before": [5, 4], "after": [4, 5]},
            },
        ],
        "final_state": {"array": [2, 4, 5]},
        "summary": {"event_count": 4, "status": "completed"},
    }


def test_versioning_and_schema_is_valid_draft_2020_12() -> None:
    assert is_supported_version(CURRENT_VTA_VERSION)
    assert not is_supported_version("9.9")
    assert assert_supported_version("1.0") == "1.0"
    with pytest.raises(UnsupportedVTAVersionError):
        assert_supported_version("2.0")

    schema = load_vta_schema("1.0")
    jsonschema.Draft202012Validator.check_schema(schema)


def test_json_schema_accepts_valid_trace_and_rejects_invalid() -> None:
    schema = load_vta_schema("1.0")
    trace = _sample_trace()
    jsonschema.validate(instance=trace, schema=schema)

    # Reject unknown event type
    bad_type = copy.deepcopy(trace)
    bad_type["events"][0]["type"] = "teleport"
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(instance=bad_type, schema=schema)

    # Reject extra top-level property
    bad_extra = copy.deepcopy(trace)
    bad_extra["unexpected"] = 123
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(instance=bad_extra, schema=schema)

    # Reject invalid payload for event type
    bad_payload = copy.deepcopy(trace)
    bad_payload["events"][0]["payload"] = {"i": 0}
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(instance=bad_payload, schema=schema)


def test_pydantic_vta_trace_validation() -> None:
    trace_dict = _sample_trace()
    model = VTATrace.model_validate(trace_dict)
    assert model.trace_id == "tr_test_001"
    assert len(model.events) == 4
    assert model.events[0].type == "compare"
    assert model.events[1].type == "swap"

    bad = copy.deepcopy(trace_dict)
    bad["events"][1]["payload"]["before"] = [5]  # wrong tuple length
    with pytest.raises(ValidationError):
        VTATrace.model_validate(bad)


def test_replay_trace_and_immutability() -> None:
    trace = _sample_trace()
    original_initial = copy.deepcopy(trace["initial_state"])

    final_state = replay_trace(trace)
    assert final_state == trace["final_state"]
    assert trace["initial_state"] == original_initial

    mid_state = replay_trace(trace, up_to_seq=1)
    assert mid_state == {"array": [2, 5, 4]}


def test_reducer_all_mvp_events_and_errors() -> None:
    # write
    s = apply_event(
        {"array": [1, 2, 3]},
        {"seq": 0, "event_id": "e0", "type": "write", "payload": {"index": 1, "old_value": 2, "new_value": 9}},
    )
    assert s == {"array": [1, 9, 3]}

    # graph events
    s = apply_event({}, {"seq": 0, "event_id": "e0", "type": "visit_node", "payload": {"node_id": "A"}})
    s = apply_event(
        s,
        {"seq": 1, "event_id": "e1", "type": "add_edge", "payload": {"edge_id": "eAB", "source": "A", "target": "B"}},
    )
    assert s == {"visited": ["A"], "edges": [{"edge_id": "eAB", "source": "A", "target": "B"}]}

    # queue events
    s = apply_event({}, {"seq": 0, "event_id": "e0", "type": "enqueue", "payload": {"queue_id": "q1", "value": "A"}})
    s = apply_event(s, {"seq": 1, "event_id": "e1", "type": "dequeue", "payload": {"queue_id": "q1", "value": "A"}})
    assert s == {"queues": {"q1": []}}

    # stack events
    s = apply_event({}, {"seq": 0, "event_id": "e0", "type": "push", "payload": {"stack_id": "s1", "value": 42}})
    s = apply_event(s, {"seq": 1, "event_id": "e1", "type": "pop", "payload": {"stack_id": "s1", "value": 42}})
    assert s == {"stacks": {"s1": []}}

    # checkpoint
    s = apply_event(
        {"array": [1, 2]},
        {"seq": 0, "event_id": "e0", "type": "checkpoint", "payload": {"snapshot_id": "cp0", "state": {"array": [1, 2]}}},
    )
    assert s == {"array": [1, 2]}

    # error on out-of-bounds compare
    with pytest.raises(ReplayError):
        apply_event(
            {"array": [1, 2]},
            {"seq": 0, "event_id": "e0", "type": "compare", "payload": {"i": 0, "j": 5, "left": 1, "right": 2}},
        )

    # error on non-contiguous seq
    bad_trace = _sample_trace()
    bad_trace["events"][1]["seq"] = 99
    with pytest.raises(ReplayError):
        replay_trace(bad_trace)
