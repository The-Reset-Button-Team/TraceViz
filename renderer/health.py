"""Health payload: versions, encoder/GPU availability, font hash."""

from __future__ import annotations

import functools
import platform
import subprocess

from . import RENDERER_VERSION, __version__
from .backends import manim_backend
from .cache import Cache
from .config import Settings
from .encode import ffmpeg_encoders, ffmpeg_version, nvenc_available, resolve_encoder
from .fonts import resolve_fonts


@functools.lru_cache(maxsize=1)
def gpu_devices() -> tuple[str, ...]:
    """Best-effort NVIDIA device list. Empty means no GPU tool is present."""
    try:
        result = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=name",
                "--format=csv,noheader",
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=5,
            check=False,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired, OSError):
        return ()
    if result.returncode != 0:
        return ()
    return tuple(
        line.strip() for line in result.stdout.splitlines() if line.strip()
    )


def health_payload(settings: Settings, cache: Cache) -> dict:
    fonts = resolve_fonts(settings)
    encoders = ffmpeg_encoders(settings.ffmpeg)
    devices = gpu_devices()
    return {
        "status": "ok",
        "service": "traceviz-render",
        "version": __version__,
        "rendererVersion": RENDERER_VERSION,
        "schemaVersion": "cinema/v1",
        "python": platform.python_version(),
        "renderer": _selected_renderer(settings),
        "rendererRequested": settings.renderer,
        "renderers": {
            "pillow": True,
            "manim": manim_backend.manim_available(),
        },
        "manimVersion": manim_backend.manim_version(),
        "gpu": {
            "requested": settings.gpu,
            "available": bool(devices),
            "devices": list(devices),
        },
        "ffmpeg": {
            "available": ffmpeg_version(settings.ffmpeg) is not None,
            "version": ffmpeg_version(settings.ffmpeg),
        },
        "encoder": resolve_encoder(settings),
        "encoderRequested": settings.encoder,
        "encoders": {
            "libx264": "libx264" in encoders,
            "nvenc": nvenc_available(settings),
        },
        "fonts": {
            "ui": fonts.ui_path or "pillow-default",
            "mono": fonts.mono_path or "pillow-default",
            "hash": fonts.hash,
            "pillowDefault": fonts.pillows_default,
        },
        "fps": 30,
        "segment": {
            "events": settings.segment_events,
            "ms": settings.segment_ms,
        },
        "cache": cache.stats(),
    }


def _selected_renderer(settings: Settings) -> str:
    if settings.renderer == "pillow":
        return "pillow"
    if manim_backend.manim_available():
        return "manim"
    return "pillow"
