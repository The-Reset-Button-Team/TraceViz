from __future__ import annotations

import copy

import pytest
from pydantic import ValidationError

from renderer.schemas import (
    MAX_FRAMES,
    CinemaScript,
    ExportRequest,
    SegmentRequest,
    script_payload,
)


def validate(script: dict) -> CinemaScript:
    return CinemaScript.model_validate(script)


def test_valid_script_round_trips(make_script):
    script = validate(make_script())
    payload = script_payload(script)
    assert payload["schemaVersion"] == "cinema/v1"
    assert payload["frames"][0]["scene"]["kind"] == "ArrayRow"
    assert payload["provenance"]["authoritative"] == "svg"


@pytest.mark.parametrize("fps", [24, 60, 29])
def test_fps_is_fixed_30(make_script, fps):
    script = make_script()
    script["canvas"]["fps"] = fps
    with pytest.raises(ValidationError):
        validate(script)


@pytest.mark.parametrize(
    "width,height", [(4_096, 720), (320, 2_200), (321, 180), (320, 181)]
)
def test_canvas_limits_and_even_dimensions(make_script, width, height):
    script = make_script()
    script["canvas"]["width"] = width
    script["canvas"]["height"] = height
    with pytest.raises(ValidationError):
        validate(script)


def test_frame_cap(make_script):
    script = make_script()
    template = script["frames"][0]
    script["frames"] = []
    for index in range(MAX_FRAMES + 1):
        frame = copy.deepcopy(template)
        frame["seq"] = index
        frame["startMs"] = index
        script["frames"].append(frame)
    with pytest.raises(ValidationError):
        validate(script)


def test_narration_limit(make_script):
    script = make_script()
    script["frames"][0]["narration"] = "x" * 2_001
    with pytest.raises(ValidationError):
        validate(script)


def test_event_payload_limit(make_script):
    script = make_script()
    script["frames"][0]["event"]["payload"] = {"blob": "x" * 40_000}
    with pytest.raises(ValidationError):
        validate(script)


def test_extra_keys_are_rejected(make_script):
    script = make_script()
    script["unexpected"] = True
    with pytest.raises(ValidationError):
        validate(script)


def test_schema_version_and_authority_are_literal(make_script):
    bad_version = make_script()
    bad_version["schemaVersion"] = "cinema/v2"
    with pytest.raises(ValidationError):
        validate(bad_version)

    bad_authority = make_script()
    bad_authority["provenance"]["authoritative"] = "video"
    with pytest.raises(ValidationError):
        validate(bad_authority)


def test_frame_order_and_duration(make_script):
    duplicate_seq = make_script()
    duplicate_seq["frames"][1]["seq"] = duplicate_seq["frames"][0]["seq"]
    with pytest.raises(ValidationError):
        validate(duplicate_seq)

    reversed_start = make_script()
    reversed_start["frames"][1]["startMs"] = 0 - 1
    with pytest.raises(ValidationError):
        validate(reversed_start)

    # A segment's first frame is the prior state and may have zero duration.
    zero_duration = make_script()
    zero_duration["frames"][0]["durationMs"] = 0
    validate(zero_duration)

    negative_duration = make_script()
    negative_duration["frames"][1]["durationMs"] = -1
    with pytest.raises(ValidationError):
        validate(negative_duration)


def test_segment_request_size_limit(make_script):
    script = make_script()
    payload = {"key": "a" * 64, "script": script}
    request = SegmentRequest.model_validate(payload)
    assert request.key == "a" * 64


def test_export_request_requires_a_lane(make_script):
    with pytest.raises(ValidationError):
        ExportRequest.model_validate({"lanes": [], "keys": []})


def test_export_lane_limit_and_key_shape():
    key = "a" * 64
    with pytest.raises(ValidationError):
        ExportRequest.model_validate(
            {
                "lanes": [
                    {"keys": [key]},
                    {"keys": [key]},
                    {"keys": [key]},
                ]
            }
        )
    with pytest.raises(ValidationError):
        ExportRequest.model_validate({"keys": ["A" * 64]})
    with pytest.raises(ValidationError):
        ExportRequest.model_validate({"keys": ["abc"]})


def test_export_keys_become_a_baseline_lane():
    key = "b" * 64
    request = ExportRequest.model_validate({"keys": [key]})
    lanes = request.normalized_lanes()
    assert len(lanes) == 1
    assert lanes[0].role == "baseline"


def test_render_script_hash_ignores_provenance(make_script):
    from renderer.schemas import CinemaScript, script_hash

    base = CinemaScript.model_validate(make_script())
    other = copy.deepcopy(make_script())
    other["provenance"]["runId"] = "another-run"
    other["provenance"]["label"] = "Passes checks (50 inputs)"
    assert script_hash(base) == script_hash(CinemaScript.model_validate(other))


def test_export_accepts_client_metadata():
    from renderer.schemas import ExportRequest

    key = "a" * 64
    request = ExportRequest.model_validate(
        {
            "schemaVersion": "cinema/v1",
            "lanes": [{"lane": "baseline", "title": "Baseline", "keys": [key]}],
            "keys": [key],
            "chapters": [],
            "canvas": {"width": 1280, "height": 720, "fps": 30},
            "theme": "light",
        }
    )
    assert request.normalized_lanes()[0].role == "baseline"
