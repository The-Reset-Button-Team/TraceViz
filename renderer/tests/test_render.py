from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest
from PIL import Image

from renderer import encode
from renderer.backends import manim_backend
from renderer.render import choose_backend, render_segment
from renderer.schemas import CinemaScript, script_hash

requires_ffmpeg = pytest.mark.skipif(
    shutil.which("ffprobe") is None or shutil.which("ffmpeg") is None,
    reason="ffmpeg/ffprobe required",
)


def _script(payload: dict) -> CinemaScript:
    return CinemaScript.model_validate(payload)


@requires_ffmpeg
def test_segment_renders_real_mp4(settings, make_script, key_for_script, tmp_path: Path):
    payload = make_script(frame_count=3)
    key = key_for_script(payload)
    result = render_segment(_script(payload), key, tmp_path / "out", settings)

    assert result.video.exists()
    assert result.frame_count == 9  # 3 × 100 ms at 30 fps
    assert result.duration_ms == 300
    stream = encode.probe_video_stream(result.video, settings)
    assert stream["codec_name"] == "h264"
    assert int(stream["width"]) == 320
    assert int(stream["height"]) == 180
    assert stream.get("avg_frame_rate") in {"30/1", "30000/1001"}
    duration = encode.probe_duration_ms(result.video, settings)
    assert abs(duration - result.duration_ms) <= 80

    image = Image.open(result.poster)
    assert image.format == "JPEG"

    meta = json.loads(result.meta.read_text(encoding="utf-8"))
    assert meta["key"] == key
    assert meta["authoritative"] == "svg"
    assert meta["provenance"]["authoritative"] == "svg"
    assert meta["frameCount"] == 9
    assert meta["durationMs"] == 300
    assert meta["eventTimesMs"][0] == {"seq": 0, "ms": 0}
    assert meta["scriptHash"] == script_hash(_script(payload))


@requires_ffmpeg
def test_empty_script_renders_one_second_blank(settings, make_script, tmp_path: Path):
    payload = make_script()
    payload["frames"] = []
    result = render_segment(_script(payload), "c" * 64, tmp_path / "blank", settings)
    assert result.duration_ms == 1000
    duration = encode.probe_duration_ms(result.video, settings)
    assert abs(duration - 1000) <= 80


def test_backend_selection_respects_availability(settings):
    assert choose_backend(settings) == "pillow"
    if not manim_backend.manim_available():
        forced = type(settings)(
            cache_dir=settings.cache_dir,
            renderer="manim",
            encoder="libx264",
        )
        assert choose_backend(forced) == "pillow"
    forced_pillow = type(settings)(
        cache_dir=settings.cache_dir,
        renderer="pillow",
        encoder="libx264",
    )
    assert choose_backend(forced_pillow) == "pillow"


def test_manim_find_output_skips_partial_movie_files(tmp_path: Path):
    partial = tmp_path / "partial_movie_files" / "PlannedScene" / "00000_wait.mp4"
    partial.parent.mkdir(parents=True, exist_ok=True)
    partial.write_bytes(b"partial")
    final = tmp_path / "videos" / "720p30" / "segment.mp4"
    final.parent.mkdir(parents=True, exist_ok=True)
    final.write_bytes(b"final")

    assert manim_backend._find_output(tmp_path) == final
