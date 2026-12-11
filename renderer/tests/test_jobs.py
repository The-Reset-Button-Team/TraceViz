from __future__ import annotations

import threading
import time

from renderer.jobs import JobManager


def _wait(manager: JobManager, job_id: str, timeout: float = 10.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        job = manager.get(job_id)
        if job is not None and job["status"] in {"ready", "failed", "cancelled"}:
            return job
        time.sleep(0.01)
    raise AssertionError("job did not finish")


def test_duplicate_key_coalesces_into_one_job():
    manager = JobManager(max_workers=2)
    release = threading.Event()
    calls: list[int] = []

    def task(progress):
        calls.append(1)
        progress(0.5)
        assert release.wait(5)
        return "/v1/segments/done.mp4"

    first, created_first = manager.submit(task, key="a" * 64)
    second, created_second = manager.submit(task, key="a" * 64)
    assert created_first is True
    assert created_second is False
    assert first.id == second.id
    release.set()
    job = _wait(manager, first.id)
    assert job["status"] == "ready"
    assert job["url"] == "/v1/segments/done.mp4"
    assert len(calls) == 1
    manager.shutdown()


def test_different_keys_run_separately():
    manager = JobManager(max_workers=2)
    first, created_first = manager.submit(lambda progress: "/a", key="a" * 64)
    second, created_second = manager.submit(lambda progress: "/b", key="b" * 64)
    assert created_first and created_second
    assert first.id != second.id
    assert _wait(manager, first.id)["status"] == "ready"
    assert _wait(manager, second.id)["status"] == "ready"
    manager.shutdown()


def test_failure_is_reported_and_key_can_retry():
    manager = JobManager(max_workers=1)

    def failing(progress):
        raise RuntimeError("boom")

    job, _ = manager.submit(failing, key="a" * 64)
    result = _wait(manager, job.id)
    assert result["status"] == "failed"
    assert "boom" in result["error"]
    retried, created = manager.submit(lambda progress: "/ok", key="a" * 64)
    assert created is True
    assert retried.id != job.id
    manager.shutdown()


def test_unknown_job_returns_none():
    manager = JobManager(max_workers=1)
    assert manager.get("f" * 32) is None
    manager.shutdown()
