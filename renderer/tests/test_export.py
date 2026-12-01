from __future__ import annotations

import shutil
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from renderer import encode
from renderer.config import Settings

requires_ffmpeg = pytest.mark.skipif(
    shutil.which("ffprobe") is None or shutil.which("ffmpeg") is None,
    reason="ffmpeg/ffprobe required",
)


def _wait(client: TestClient, job_id: str, timeout: float = 120.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        job = client.get(f"/v1/jobs/{job_id}").json()
        if job["status"] in {"ready", "failed", "cancelled"}:
            return job
        time.sleep(0.05)
    raise AssertionError("export job did not finish")


def _segment(client: TestClient, key: str, script: dict) -> None:
    response = client.post("/v1/segments", json={"key": key, "script": script})
    assert response.status_code == 202
    job = _wait(client, response.json()["jobId"])
    assert job["status"] == "ready", job


def _export(client: TestClient, body: dict) -> tuple[dict, str]:
    response = client.post("/v1/exports", json=body)
    assert response.status_code == 202, response.text
    payload = response.json()
    job = _wait(client, payload["jobId"])
    assert job["status"] == "ready", job
    return job, payload["exportId"]


@requires_ffmpeg
def test_side_by_side_export_with_chapters_vtt_and_manifest(
    client: TestClient,
    settings: Settings,
    make_script,
    key_for_script,
    tmp_path: Path,
):
    baseline = make_script(frame_count=3, validation_ok=True)
    challenger = make_script(frame_count=3, validation_ok=False)
    challenger["frames"][0]["narration"] = "challenger diverges"
    baseline_key = key_for_script(baseline)
    challenger_key = key_for_script(challenger)
    _segment(client, baseline_key, baseline)
    _segment(client, challenger_key, challenger)

    job, export_id = _export(
        client,
        {
            "title": "Bubble vs Insertion",
            "lanes": [
                {"role": "baseline", "runId": "run-base", "keys": [baseline_key]},
                {
                    "role": "challenger",
                    "runId": "run-challenge",
                    "keys": [challenger_key],
                },
            ],
            "chapters": [{"title": "Compare", "startMs": 0}],
            "divergence": {"seq": 1},
        },
    )
    assert job["url"].endswith(".mp4")

    mp4 = client.get(f"/v1/exports/{export_id}.mp4")
    assert mp4.status_code == 200
    assert b"ftyp" in mp4.content[:64]
    local = tmp_path / "export.mp4"
    local.write_bytes(mp4.content)
    stream = encode.probe_video_stream(local, settings)
    assert stream["codec_name"] == "h264"
    assert int(stream["width"]) == 640  # two 320-wide lanes side by side
    assert int(stream["height"]) == 180
    duration_ms = encode.probe_duration_ms(local, settings)
    expected = settings.title_ms + 300  # title card + one 300 ms segment per lane
    assert abs(duration_ms - expected) <= 250

    probe = encode.probe(local, settings)
    chapters = probe.get("chapters") or []
    titles = [chapter.get("tags", {}).get("title") for chapter in chapters]
    assert "Title" in titles
    assert "Compare" in titles

    manifest = client.get(f"/v1/exports/{export_id}.json")
    assert manifest.status_code == 200
    data = manifest.json()
    assert data["authoritative"] == "svg"
    assert data["unverified"] is True
    assert len(data["lanes"]) == 2
    assert data["lanes"][0]["role"] == "baseline"
    assert data["lanes"][1]["role"] == "challenger"
    assert data["divergence"]["seq"] == 1
    assert data["durationMs"] == expected
    assert data["width"] == 640

    vtt = client.get(f"/v1/exports/{export_id}.vtt")
    assert vtt.status_code == 200
    assert vtt.text.startswith("WEBVTT")
    assert "[baseline]" in vtt.text
    assert "challenger diverges" in vtt.text

    # Export keys stay pinned against LRU eviction.
    cache = client.app.state.cache
    assert cache.lookup_segment(baseline_key).pinned is True
    assert cache.lookup_segment(challenger_key).pinned is True


@requires_ffmpeg
def test_single_lane_export_uses_baseline_width(
    client: TestClient, settings: Settings, make_script, key_for_script, tmp_path: Path
):
    script = make_script(frame_count=2)
    key = key_for_script(script)
    _segment(client, key, script)
    _job, export_id = _export(
        client,
        {
            "keys": [key],
            "chapters": [{"title": "Run", "startMs": 0}],
        },
    )
    mp4 = client.get(f"/v1/exports/{export_id}.mp4")
    assert mp4.status_code == 200
    local = tmp_path / "single.mp4"
    local.write_bytes(mp4.content)
    stream = encode.probe_video_stream(local, settings)
    assert int(stream["width"]) == 320
    assert int(stream["height"]) == 180
    chapters = encode.probe(local, settings).get("chapters") or []
    assert any(
        chapter.get("tags", {}).get("title") == "Run" for chapter in chapters
    )
