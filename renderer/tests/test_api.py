from __future__ import annotations

import copy
import time
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from renderer.app import create_app


def _wait(client: TestClient, job_id: str, timeout: float = 90.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        response = client.get(f"/v1/jobs/{job_id}")
        assert response.status_code == 200
        job = response.json()
        if job["status"] in {"ready", "failed", "cancelled"}:
            return job
        time.sleep(0.05)
    raise AssertionError(f"job {job_id} did not finish")


def _render(client: TestClient, key: str, script: dict) -> dict:
    response = client.post("/v1/segments", json={"key": key, "script": script})
    assert response.status_code == 202, response.text
    body = response.json()
    job = _wait(client, body["jobId"])
    assert job["status"] == "ready", job
    return job


def test_health_reports_versions_and_font_hash(client: TestClient):
    response = client.get("/healthz")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["schemaVersion"] == "cinema/v1"
    assert data["fps"] == 30
    assert data["renderer"] == "pillow"
    assert data["encoders"]["libx264"] is True
    assert data["encoder"] == "libx264"
    assert len(data["fonts"]["hash"]) == 64
    assert data["python"]
    assert "cache" in data


def test_segment_render_cached_assets_and_etag(
    client: TestClient, make_script, key_for_script
):
    script = make_script(frame_count=3)
    key = key_for_script(script)
    _render(client, key, script)

    mp4 = client.get(f"/v1/segments/{key}.mp4")
    assert mp4.status_code == 200
    assert mp4.headers["content-type"] == "video/mp4"
    assert mp4.headers["cache-control"].endswith("immutable")
    etag = mp4.headers["etag"]
    assert etag
    assert b"ftyp" in mp4.content[:64]

    not_modified = client.get(
        f"/v1/segments/{key}.mp4", headers={"If-None-Match": etag}
    )
    assert not_modified.status_code == 304

    meta = client.get(f"/v1/segments/{key}.json")
    assert meta.status_code == 200
    payload = meta.json()
    assert payload["key"] == key
    assert payload["durationMs"] == 300
    assert payload["eventTimesMs"][0] == {"seq": 0, "ms": 0}

    poster = client.get(f"/v1/segments/{key}.jpg")
    assert poster.status_code == 200
    assert poster.headers["content-type"] == "image/jpeg"

    cached = client.post("/v1/segments", json={"key": key, "script": script})
    assert cached.status_code == 200
    assert cached.json()["cached"] is True


def test_same_key_different_script_conflicts(
    client: TestClient, make_script, key_for_script
):
    script = make_script(frame_count=2)
    key = key_for_script(script)
    _render(client, key, script)
    changed = copy.deepcopy(script)
    changed["frames"][0]["narration"] = "different narration"
    response = client.post("/v1/segments", json={"key": key, "script": changed})
    assert response.status_code == 409


def test_path_traversal_and_unknown_assets(client: TestClient):
    traversal = client.get("/v1/segments/%2E%2E%2F%2E%2E%2Fetc.mp4")
    assert traversal.status_code == 404
    bad_ext = client.get(f"/v1/segments/{'a' * 64}.exe")
    assert bad_ext.status_code == 404
    missing = client.get(f"/v1/segments/{'b' * 64}.mp4")
    assert missing.status_code == 404
    bad_job = client.get("/v1/jobs/not-a-job")
    assert bad_job.status_code == 404
    bad_export = client.get("/v1/exports/not-an-export.mp4")
    assert bad_export.status_code == 404


def test_invalid_script_is_422(client: TestClient, make_script, key_for_script):
    script = make_script()
    script["canvas"]["fps"] = 60
    response = client.post(
        "/v1/segments", json={"key": key_for_script(script), "script": script}
    )
    assert response.status_code == 422


def test_body_size_limit(settings, make_script, key_for_script, tmp_path):
    tiny = replace(settings, cache_dir=tmp_path / "tiny", max_script_bytes=64)
    app = create_app(tiny)
    with TestClient(app) as client:
        script = make_script()
        response = client.post(
            "/v1/segments",
            json={"key": key_for_script(script), "script": script},
        )
        assert response.status_code == 413


def test_export_with_missing_segment_fails(client: TestClient):
    response = client.post(
        "/v1/exports",
        json={"lanes": [{"keys": ["f" * 64]}]},
    )
    assert response.status_code == 202
    job = _wait(client, response.json()["jobId"])
    assert job["status"] == "failed"
    assert "not cached" in (job["error"] or "")


def test_export_artifact_is_not_ready_before_job(
    client: TestClient, make_script, key_for_script
):
    script = make_script(frame_count=1)
    key = key_for_script(script)
    _render(client, key, script)
    response = client.post("/v1/exports", json={"keys": [key]})
    export_id = response.json()["exportId"]
    # The job may already have won the race; either 200 (ready) or 404 is valid.
    artifact = client.get(f"/v1/exports/{export_id}.mp4")
    assert artifact.status_code in {200, 404}
    _wait(client, response.json()["jobId"])
    assert client.get(f"/v1/exports/{export_id}.mp4").status_code == 200


def test_cors_allows_the_browser_origin(client):
    response = client.options(
        "/v1/segments",
        headers={
            "Origin": "http://localhost:5174",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code in (200, 204)
    assert response.headers["access-control-allow-origin"] in {
        "http://localhost:5174",
        "*",
    }
