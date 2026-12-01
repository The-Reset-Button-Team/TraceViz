"""FastAPI service for the Cinema renderer.

Route contract (docs/CINEMA.md):

    GET  /healthz
    POST /v1/segments {key, script}      200 cached | 202 {jobId}
    GET  /v1/segments/{key}.mp4|.json|.jpg
    POST /v1/exports {lanes|keys,chapters,divergence} -> job
    GET  /v1/exports/{id}.mp4|.json|.vtt
    GET  /v1/jobs/{id}
"""

from __future__ import annotations

import os
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from . import RENDERER_VERSION
from .cache import Cache
from .canon import etag_for, normalize_etag
from .config import Settings
from .export import build_export
from .health import health_payload
from .jobs import JobManager
from .paths import (
    EXPORT_EXTS,
    MEDIA_TYPES,
    SEGMENT_EXTS,
    is_id,
    is_key,
    split_asset,
)
from .render import render_segment
from .schemas import ExportRequest, SegmentRequest, script_hash

IMMUTABLE = "public, max-age=31536000, immutable"


def _segment_payload(key: str, meta: dict) -> dict:
    return {
        "key": key,
        "status": "ready",
        "cached": True,
        "url": f"/v1/segments/{key}.mp4",
        "posterUrl": f"/v1/segments/{key}.jpg",
        "jsonUrl": f"/v1/segments/{key}.json",
        "durationMs": meta.get("durationMs"),
        "frameCount": meta.get("frameCount"),
        "etag": etag_for(key),
    }


def _etag_matches(header: str | None, token: str) -> bool:
    if not header:
        return False
    for value in header.split(","):
        if normalize_etag(value) == token:
            return True
    return False


def _file_response(
    path,
    token: str,
    media_type: str,
    request: Request,
) -> Response:
    headers = {
        "ETag": etag_for(token),
        "Cache-Control": IMMUTABLE,
    }
    if _etag_matches(request.headers.get("if-none-match"), token):
        return Response(status_code=304, headers=headers)
    return FileResponse(path, media_type=media_type, headers=headers)


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved = settings or Settings.from_env()
    cache = Cache(
        resolved.cache_dir,
        max_bytes=resolved.max_cache_bytes,
        ttl_seconds=resolved.cache_ttl_seconds,
    )
    jobs = JobManager(max_workers=resolved.workers)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        resolved.cache_dir.mkdir(parents=True, exist_ok=True)
        cache.sweep()
        try:
            yield
        finally:
            jobs.shutdown(wait=True)

    app = FastAPI(
        title="TraceViz Cinema Renderer",
        version=RENDERER_VERSION,
        lifespan=lifespan,
    )
    app.state.settings = resolved
    app.state.cache = cache
    app.state.jobs = jobs

    allowed = os.environ.get("CINEMA_ALLOWED_ORIGINS") or (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:5174,http://127.0.0.1:5174"
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in allowed.split(",") if o.strip()],
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["content-type"],
    )

    @app.middleware("http")
    async def _limit_body(request: Request, call_next):
        if request.method in {"POST", "PUT", "PATCH"}:
            raw = request.headers.get("content-length")
            if raw is not None:
                try:
                    if int(raw) > resolved.max_script_bytes:
                        return JSONResponse(
                            {"detail": "request body too large"}, status_code=413
                        )
                except ValueError:
                    return JSONResponse(
                        {"detail": "invalid content-length"}, status_code=400
                    )
        return await call_next(request)

    @app.get("/healthz")
    def healthz() -> dict:
        return health_payload(resolved, cache)

    @app.post("/v1/segments")
    def post_segment(body: SegmentRequest) -> Response:
        key = body.key
        content_hash = script_hash(body.script)
        record = cache.lookup_segment(key)
        if record is not None:
            if record.script_hash and record.script_hash != content_hash:
                raise HTTPException(
                    status_code=409,
                    detail="segment key already cached with a different script",
                )
            return JSONResponse(_segment_payload(key, record.meta), status_code=200)

        url = f"/v1/segments/{key}.mp4"

        def task(progress) -> str:
            work = cache.new_workdir()
            try:
                result = render_segment(
                    body.script, key, work, resolved, progress
                )
                cache.commit_segment(
                    key,
                    {
                        "mp4": result.video,
                        "json": result.meta,
                        "jpg": result.poster,
                    },
                    result.metadata,
                )
            finally:
                cache.cleanup_workdir(work)
            return url

        job, _created = jobs.submit(task, key=key, url_hint=url)
        return JSONResponse(
            {
                "jobId": job.id,
                "key": key,
                "status": job.status,
                "url": url,
            },
            status_code=202,
        )

    @app.get("/v1/segments/{name}")
    def get_segment(name: str, request: Request) -> Response:
        split = split_asset(name, SEGMENT_EXTS)
        if split is None:
            raise HTTPException(status_code=404, detail="segment artifact not found")
        key, ext = split
        if not is_key(key):
            raise HTTPException(status_code=404, detail="invalid segment key")
        path = cache.segment_file(key, ext)
        if path is None:
            raise HTTPException(status_code=404, detail="segment artifact not found")
        return _file_response(path, key, MEDIA_TYPES[ext], request)

    @app.post("/v1/exports")
    def post_export(body: ExportRequest) -> Response:
        export_id = uuid.uuid4().hex
        keys = [key for lane in body.normalized_lanes() for key in lane.keys]

        def task(progress) -> str:
            # Pin before stitching so a concurrent cache commit cannot evict a
            # lane segment out from under the export.
            cache.pin(keys)
            work = cache.new_workdir()
            try:
                result = build_export(
                    export_id, body, cache, resolved, work, progress
                )
                cache.commit_export(
                    export_id,
                    {
                        "mp4": result.mp4,
                        "json": result.manifest_path,
                        "vtt": result.vtt_path,
                    },
                    result.manifest,
                )
            except Exception:
                cache.unpin(keys)
                raise
            finally:
                cache.cleanup_workdir(work)
            return f"/v1/exports/{export_id}.mp4"

        # The export artifact and its job share one id, so clients can poll
        # the job and download /v1/exports/{id}.mp4 without a second handle.
        job, _created = jobs.submit(
            task,
            job_id=export_id,
            url_hint=f"/v1/exports/{export_id}.mp4",
        )
        return JSONResponse(
            {
                "jobId": job.id,
                "exportId": export_id,
                "status": job.status,
                "url": f"/v1/exports/{export_id}.mp4",
            },
            status_code=202,
        )

    @app.get("/v1/exports/{name}")
    def get_export(name: str, request: Request) -> Response:
        split = split_asset(name, EXPORT_EXTS)
        if split is None:
            raise HTTPException(status_code=404, detail="export artifact not found")
        export_id, ext = split
        if not is_id(export_id):
            raise HTTPException(status_code=404, detail="invalid export id")
        path = cache.export_file(export_id, ext)
        if path is None:
            raise HTTPException(status_code=404, detail="export artifact not ready")
        return _file_response(path, f"exp-{export_id}", MEDIA_TYPES[ext], request)

    @app.get("/v1/jobs/{job_id}")
    def get_job(job_id: str) -> dict:
        if not is_id(job_id):
            raise HTTPException(status_code=404, detail="job not found")
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="job not found")
        return job

    return app


app = create_app()
