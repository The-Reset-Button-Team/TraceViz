"""Segment render orchestration: CinemaScript -> MP4 + poster + metadata."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from . import RENDERER_VERSION, encode
from .backends import manim_backend, pillow
from .config import Settings
from .plan import FramePlan, build_frame_plan
from .schemas import CinemaScript, script_hash, script_payload

ProgressCallback = Callable[[float], None]


@dataclass(frozen=True)
class RenderResult:
    video: Path
    poster: Path
    meta: Path
    duration_ms: int
    frame_count: int
    backend: str
    encoder: str
    metadata: dict


def choose_backend(settings: Settings) -> str:
    """Pick the segment backend.

    ``auto`` uses Manim when it is installed because the semantic-step scene
    (one ``Transform`` per step, not one still per frame) gives the 3b1b-style
    continuity while staying fast enough for cached segments. Pillow is the
    deterministic fallback and can be requested explicitly with
    ``CINEMA_RENDERER=pillow`` for the fastest local loop.
    """
    if settings.renderer == "pillow":
        return "pillow"
    if settings.renderer == "manim":
        return "manim" if manim_backend.manim_available() else "pillow"
    return "manim" if manim_backend.manim_available() else "pillow"


def _atomic_write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.tmp-{os.getpid()}")
    tmp.write_text(
        json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True),
        encoding="utf-8",
    )
    os.replace(tmp, path)


def _metadata(
    script: CinemaScript,
    key: str,
    plan: FramePlan,
    backend: str,
    encoder: str,
    backend_error: str | None,
) -> dict:
    payload = script_payload(script)
    frames = []
    windows = {window.index: window for window in plan.timing.steps}
    for index, frame in enumerate(payload.get("frames") or []):
        window = windows.get(index)
        frames.append(
            {
                "seq": frame.get("seq", index),
                "startMs": window.start_ms if window else 0,
                "durationMs": frame.get("durationMs", 0),
                "narration": frame.get("narration", ""),
                "stateHash": frame.get("stateHash", ""),
                "eventType": (frame.get("event") or {}).get("type")
                if isinstance(frame.get("event"), dict)
                else None,
            }
        )
    metadata = {
        "schemaVersion": "cinema/v1",
        "key": key,
        "scriptHash": script_hash(script),
        "rendererVersion": script.rendererVersion,
        "serviceVersion": RENDERER_VERSION,
        "layoutVersion": script.layoutVersion,
        "recipesHash": script.recipesHash,
        "theme": script.theme,
        "canvas": payload.get("canvas"),
        "fps": 30,
        "frameCount": plan.frame_count,
        "durationMs": plan.duration_ms,
        "eventTimesMs": [
            {"seq": seq, "ms": ms} for seq, ms in plan.event_times_ms
        ],
        "frames": frames,
        "provenance": payload.get("provenance"),
        "fork": payload.get("fork"),
        "divergence": payload.get("divergence"),
        "authoritative": "svg",
        "backend": backend,
        "encoder": encoder,
    }
    if backend_error:
        metadata["backendFallback"] = backend_error
    return metadata


def render_segment(
    script: CinemaScript,
    key: str,
    out_dir: Path,
    settings: Settings,
    progress: ProgressCallback | None = None,
) -> RenderResult:
    """Render a segment into ``out_dir`` without touching the cache index.

    The cache commits these files atomically once rendering succeeds, so a
    crash cannot leave a half-written immutable object behind.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    plan = build_frame_plan(script)
    backend = choose_backend(settings)
    video = out_dir / "video.mp4"
    poster = out_dir / "poster.jpg"
    meta_path = out_dir / "meta.json"
    backend_error: str | None = None

    def scaled(callback: ProgressCallback | None) -> ProgressCallback:
        def inner(value: float) -> None:
            if callback is not None:
                callback(max(0.0, min(1.0, value)) * 0.9)

        return inner

    if backend == "manim":
        try:
            encoder = manim_backend.render_video(
                plan, video, out_dir, settings, scaled(progress)
            )
        except Exception as exc:  # noqa: BLE001 - documented fallback
            backend_error = f"manim: {exc}"
            fallback_progress = scaled(progress)
            encoder = pillow.render_video(
                plan, video, out_dir / "pillow", settings, fallback_progress
            )
            backend = "pillow"
    else:
        encoder = pillow.render_video(
            plan, video, out_dir, settings, scaled(progress)
        )

    encode.extract_poster(video, poster, settings)
    metadata = _metadata(script, key, plan, backend, encoder, backend_error)
    _atomic_write_json(meta_path, metadata)
    if progress is not None:
        progress(1.0)
    return RenderResult(
        video=video,
        poster=poster,
        meta=meta_path,
        duration_ms=plan.duration_ms,
        frame_count=plan.frame_count,
        backend=backend,
        encoder=encoder,
        metadata=metadata,
    )
