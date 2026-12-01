"""In-process render jobs with per-key coalescing.

A second POST for the same segment key while its render is queued/running gets
the same job id, so duplicate prefetches never fan out into duplicate ffmpeg
work. Jobs are intentionally ephemeral: the cache is the durable record.
"""

from __future__ import annotations

import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Callable

ProgressCallback = Callable[[float], None]
Task = Callable[[ProgressCallback], str]

_ACTIVE = {"queued", "rendering"}


@dataclass
class Job:
    id: str
    kind: str
    key: str | None = None
    status: str = "queued"
    progress: float = 0.0
    error: str | None = None
    url: str | None = None
    created_at: float = field(default_factory=time.time)

    def view(self) -> dict:
        return {
            "id": self.id,
            "key": self.key,
            "status": self.status,
            "progress": round(self.progress, 4),
            "error": self.error,
            "url": self.url,
        }


class JobManager:
    def __init__(self, max_workers: int = 2) -> None:
        self._executor = ThreadPoolExecutor(
            max_workers=max(1, int(max_workers)), thread_name_prefix="cinema"
        )
        self._jobs: dict[str, Job] = {}
        self._active_by_key: dict[str, str] = {}
        self._lock = threading.RLock()
        self._closed = False

    def submit(
        self,
        task: Task,
        key: str | None = None,
        job_id: str | None = None,
        url_hint: str | None = None,
    ) -> tuple[Job, bool]:
        """Submit a render. Returns ``(job, created)``.

        With ``key`` set, an already-active job for that key is returned
        instead of scheduling a duplicate.
        """
        with self._lock:
            if key is not None:
                active_id = self._active_by_key.get(key)
                if active_id is not None:
                    active = self._jobs.get(active_id)
                    if active is not None and active.status in _ACTIVE:
                        return active, False
            identifier = job_id or uuid.uuid4().hex
            job = Job(id=identifier, kind="segment" if key else "export", key=key)
            self._jobs[job.id] = job
            if key is not None:
                self._active_by_key[key] = job.id
        self._executor.submit(self._run, job.id, task, url_hint)
        return job, True

    def _run(self, job_id: str, task: Task, url_hint: str | None) -> None:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None or self._closed:
                return
            job.status = "rendering"
            job.progress = 0.01
            key = job.key

        def progress(value: float) -> None:
            with self._lock:
                current = self._jobs.get(job_id)
                if current is not None and current.status == "rendering":
                    current.progress = max(0.0, min(1.0, float(value)))

        try:
            url = task(progress)
        except Exception as exc:  # noqa: BLE001 - surfaced through the job
            with self._lock:
                current = self._jobs.get(job_id)
                if current is not None:
                    current.status = "failed"
                    current.error = str(exc) or exc.__class__.__name__
                if key is not None:
                    self._active_by_key.pop(key, None)
            return
        with self._lock:
            current = self._jobs.get(job_id)
            if current is not None:
                current.status = "ready"
                current.progress = 1.0
                current.url = url or url_hint
            if key is not None:
                self._active_by_key.pop(key, None)

    def get(self, job_id: str) -> dict | None:
        with self._lock:
            job = self._jobs.get(job_id)
            return job.view() if job is not None else None

    def active_key(self, key: str) -> str | None:
        with self._lock:
            return self._active_by_key.get(key)

    def shutdown(self, wait: bool = True) -> None:
        with self._lock:
            self._closed = True
        self._executor.shutdown(wait=wait, cancel_futures=True)
