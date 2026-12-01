"""TraceViz Cinema render service.

The service draws a data-only CinemaScript (see ``src/cinema/types.ts``). It
never executes learner code, never invokes the interpreter, and never computes
trace state: Python only interpolates the SceneViews that the TypeScript side
already decided on, then encodes frames with ffmpeg.

Entry point: ``python -m renderer`` or ``uvicorn renderer.app:app``.
"""

from __future__ import annotations

__version__ = "0.1.0"
RENDERER_VERSION = f"renderer/v{__version__}"
SCHEMA_VERSION = "cinema/v1"
FPS = 30
