"""Service configuration from CINEMA_* environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, replace
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CACHE_DIR = REPO_ROOT / ".cache" / "renderer"

RENDERER_CHOICES = ("auto", "manim", "pillow")
ENCODER_CHOICES = ("auto", "libx264", "nvenc")


def _env_int(name: str, default: int, minimum: int = 1) -> int:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        value = int(raw)
    except ValueError:
        return default
    return value if value >= minimum else default


def _env_float(name: str, default: float, minimum: float = 0.0) -> float:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        value = float(raw)
    except ValueError:
        return default
    return value if value >= minimum else default


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_choice(name: str, default: str, choices: tuple[str, ...]) -> str:
    raw = (os.environ.get(name) or "").strip().lower()
    return raw if raw in choices else default


@dataclass(frozen=True)
class Settings:
    """Immutable service settings.

    Tests construct ``Settings`` directly (or with ``replace``) so nothing
    depends on ambient environment variables.
    """

    cache_dir: Path = DEFAULT_CACHE_DIR
    cache_gb: float = 2.0
    cache_ttl_seconds: int = 7 * 24 * 60 * 60
    workers: int = 2
    renderer: str = "auto"  # auto | manim | pillow
    gpu: bool = False
    encoder: str = "auto"  # auto | libx264 | nvenc
    segment_events: int = 10
    segment_ms: int = 5_000
    max_script_bytes: int = 8 * 1024 * 1024
    ffmpeg: str = "ffmpeg"
    ffprobe: str = "ffprobe"
    fps: int = 30
    title_ms: int = 1_500
    font_ui: str | None = None
    font_mono: str | None = None
    host: str = "0.0.0.0"
    port: int = 8_000

    @property
    def max_cache_bytes(self) -> int:
        return max(0, int(self.cache_gb * 1024 * 1024 * 1024))

    @classmethod
    def from_env(cls) -> "Settings":
        cache_dir = os.environ.get("CINEMA_CACHE_DIR")
        return cls(
            cache_dir=Path(cache_dir) if cache_dir else DEFAULT_CACHE_DIR,
            cache_gb=_env_float("CINEMA_CACHE_GB", 2.0, 0.0),
            cache_ttl_seconds=_env_int(
                "CINEMA_CACHE_TTL_SECONDS", 7 * 24 * 60 * 60, 1
            ),
            workers=_env_int("CINEMA_WORKERS", 2, 1),
            renderer=_env_choice("CINEMA_RENDERER", "auto", RENDERER_CHOICES),
            gpu=_env_bool("CINEMA_GPU", False),
            encoder=_env_choice("CINEMA_ENCODER", "auto", ENCODER_CHOICES),
            segment_events=_env_int("CINEMA_SEGMENT_EVENTS", 10, 1),
            segment_ms=_env_int("CINEMA_SEGMENT_MS", 5_000, 1),
            max_script_bytes=_env_int(
                "CINEMA_MAX_SCRIPT_BYTES", 8 * 1024 * 1024, 1
            ),
            ffmpeg=os.environ.get("CINEMA_FFMPEG") or "ffmpeg",
            ffprobe=os.environ.get("CINEMA_FFPROBE") or "ffprobe",
            fps=30,
            title_ms=_env_int("CINEMA_TITLE_MS", 1_500, 0),
            font_ui=os.environ.get("CINEMA_FONT_UI") or None,
            font_mono=os.environ.get("CINEMA_FONT_MONO") or None,
            host=os.environ.get("CINEMA_HOST") or "0.0.0.0",
            port=_env_int("CINEMA_PORT", 8_000, 1),
        )

    def with_cache_dir(self, path: Path) -> "Settings":
        return replace(self, cache_dir=path)
