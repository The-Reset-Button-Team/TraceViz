"""Primary ManimCE backend.

When ``CINEMA_GPU=1`` the driver asks Manim for ``--renderer=opengl`` under
headless EGL; otherwise it uses the Cairo renderer. Manim's output is
transcoded through the shared encoder so cached segments and exports always
share one codec parameter set. If Manim is not installed the caller falls back
to the Pillow backend.
"""

from __future__ import annotations

import dataclasses
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Callable

from .. import encode
from ..config import REPO_ROOT, Settings
from ..plan import FramePlan
from ..scenes.geometry import palette_for

ProgressCallback = Callable[[float], None]

_DRIVER_SOURCE = '''
import json
import sys

from manim import tempconfig
from renderer.backends.manim_scene import build_scene

plan_path, media_dir, renderer = sys.argv[1], sys.argv[2], sys.argv[3]
with open(plan_path, "r", encoding="utf-8") as handle:
    plan = json.load(handle)

config_kwargs = {
    "pixel_width": plan["width"],
    "pixel_height": plan["height"],
    "frame_rate": plan["fps"],
    "media_dir": media_dir,
    "output_file": "segment",
    "format": "mp4",
    "renderer": renderer,
    "verbosity": "ERROR",
    "progress_bar": "none",
    "disable_caching": True,
    "write_to_movie": True,
}
with tempconfig(config_kwargs):
    scene = build_scene(plan)
    scene.render()
'''


def manim_available() -> bool:
    return importlib.util.find_spec("manim") is not None


def manim_version() -> str | None:
    if not manim_available():
        return None
    try:
        import manim  # type: ignore[import-not-found]

        return str(getattr(manim, "__version__", "unknown"))
    except Exception:  # pragma: no cover - broken install
        return None


def _plan_payload(plan: FramePlan) -> dict:
    palette = palette_for(plan.theme)
    return {
        "width": plan.width,
        "height": plan.height,
        "fps": 30,
        "duration_ms": plan.duration_ms,
        "theme": plan.theme,
        "palette": dataclasses.asdict(palette),
        "provenance": dict(plan.provenance),
        "steps": [
            {
                "index": step.index,
                "seq": step.seq,
                "start_ms": step.start_ms,
                "end_ms": step.end_ms,
            }
            for step in plan.timing.steps
        ],
        "frames": [
            {
                "index": frame.index,
                "step_index": frame.step_index,
                "seq": frame.seq,
                "ts_ms": frame.ts_ms,
                "caption": frame.caption,
                "elements": [dataclasses.asdict(element) for element in frame.elements],
            }
            for frame in plan.frames
        ],
    }


def _find_output(media_dir: Path) -> Path | None:
    candidates = sorted(
        p for p in media_dir.rglob("*.mp4") if "partial_movie_files" not in p.parts
    )
    for candidate in candidates:
        if candidate.name == "segment.mp4":
            return candidate
    return candidates[0] if candidates else None


def _run_driver(
    plan_path: Path, media_dir: Path, renderer: str, gpu: bool
) -> subprocess.CompletedProcess[str]:
    driver = plan_path.with_name("manim_driver.py")
    driver.write_text(_DRIVER_SOURCE, encoding="utf-8")
    env = os.environ.copy()
    existing = env.get("PYTHONPATH")
    env["PYTHONPATH"] = (
        str(REPO_ROOT) if not existing else str(REPO_ROOT) + os.pathsep + existing
    )
    if gpu:
        env.setdefault("PYOPENGL_PLATFORM", "egl")
    return subprocess.run(
        [
            sys.executable,
            str(driver),
            str(plan_path),
            str(media_dir),
            renderer,
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=1800,
        check=False,
    )


def render_video(
    plan: FramePlan,
    out_path: Path,
    work_dir: Path,
    settings: Settings,
    progress: ProgressCallback | None = None,
) -> str:
    if not manim_available():
        raise RuntimeError("Manim is not installed")
    if progress is not None:
        progress(0.1)
    plan_path = work_dir / "plan.json"
    plan_path.write_text(
        json.dumps(_plan_payload(plan), ensure_ascii=False), encoding="utf-8"
    )
    media_dir = work_dir / "manim-media"
    media_dir.mkdir(parents=True, exist_ok=True)
    renderer = "opengl" if settings.gpu else "cairo"
    result = _run_driver(plan_path, media_dir, renderer, settings.gpu)
    if result.returncode != 0 and settings.gpu:
        # OpenGL/EGL is driver-sensitive; Cairo is the documented fallback.
        renderer = "cairo"
        result = _run_driver(plan_path, media_dir, renderer, gpu=False)
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()[-2000:]
        raise RuntimeError(f"Manim render failed ({renderer}): {detail}")
    produced = _find_output(media_dir)
    if produced is None:
        raise RuntimeError("Manim produced no MP4 output")
    if progress is not None:
        progress(0.8)
    codec = encode.transcode(produced, out_path, settings, plan.width, plan.height)
    if progress is not None:
        progress(1.0)
    return codec
