"""Fixed 30 fps timing.

Integer frame maths, never floating accumulators. Each semantic step maps to a
contiguous range of global frame indices; per-step keyframes and event
timestamps are derived from the same ranges so the MP4, the JSON manifest and
the VTT narration cannot drift apart.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence

FPS = 30
FRAME_MS = 1000.0 / FPS
BLANK_DURATION_MS = 1_000
BLANK_FRAMES = round(BLANK_DURATION_MS * FPS / 1000)


def ms_to_frame(ms: float) -> int:
    """Round milliseconds to a global frame index (banker-free, half up)."""
    return int((ms * FPS / 1000.0) + 0.5)


def frames_to_ms(frames: int) -> int:
    return int((frames * 1000.0 / FPS) + 0.5)


@dataclass(frozen=True)
class StepWindow:
    """One semantic step in frame space."""

    index: int
    seq: int
    start_ms: int
    end_ms: int
    start_frame: int
    end_frame: int

    @property
    def frames(self) -> int:
        return self.end_frame - self.start_frame


@dataclass(frozen=True)
class ScheduledFrame:
    index: int
    ts_ms: int
    step_index: int
    step_frame: int
    step_frames: int
    progress: float


@dataclass(frozen=True)
class SegmentTiming:
    steps: tuple[StepWindow, ...]
    frames: tuple[ScheduledFrame, ...]
    frame_count: int
    duration_ms: int
    event_times_ms: tuple[tuple[int, int], ...]


def _frame_dicts(frames: Sequence[Any]) -> list[dict[str, Any]]:
    """Accept CinemaFrame models or already-dumped dicts."""
    out: list[dict[str, Any]] = []
    for frame in frames:
        if isinstance(frame, dict):
            out.append(frame)
        else:
            out.append(frame.model_dump(mode="json", by_alias=True))
    return out


def step_windows(frames: Sequence[Any]) -> tuple[StepWindow, ...]:
    """Map semantic frames to contiguous global frame ranges.

    Gaps between steps are folded into the previous step (a hold), and
    overlaps are resolved in favour of the later step. Rounding is monotonic,
    so consecutive windows never leave a hole in the frame sequence.
    """
    dumped = _frame_dicts(frames)
    if not dumped:
        return ()
    base_ms = int(dumped[0].get("startMs", 0))
    windows: list[StepWindow] = []
    previous_end_ms = 0
    previous_end_frame = 0
    for index, frame in enumerate(dumped):
        raw_start = int(frame.get("startMs", 0)) - base_ms
        start_ms = max(raw_start, previous_end_ms)
        duration = max(1, int(frame.get("durationMs", 1)))
        end_ms = start_ms + duration
        # A later frame cannot start before this step ends; if the client sent
        # overlapping steps, keep the window at least one frame long.
        start_frame = max(previous_end_frame, ms_to_frame(start_ms))
        end_frame = max(start_frame + 1, ms_to_frame(end_ms))
        windows.append(
            StepWindow(
                index=index,
                seq=int(frame.get("seq", index)),
                start_ms=start_ms,
                end_ms=end_ms,
                start_frame=start_frame,
                end_frame=end_frame,
            )
        )
        previous_end_ms = end_ms
        previous_end_frame = end_frame
    return tuple(windows)


def schedule(frames: Sequence[Any]) -> SegmentTiming:
    wins = step_windows(frames)
    scheduled: list[ScheduledFrame] = []
    if not wins:
        for index in range(BLANK_FRAMES):
            scheduled.append(
                ScheduledFrame(
                    index=index,
                    ts_ms=frames_to_ms(index),
                    step_index=-1,
                    step_frame=index,
                    step_frames=BLANK_FRAMES,
                    progress=1.0,
                )
            )
        frame_count = BLANK_FRAMES
        return SegmentTiming(
            steps=(),
            frames=tuple(scheduled),
            frame_count=frame_count,
            duration_ms=frames_to_ms(frame_count),
            event_times_ms=(),
        )

    for window in wins:
        count = window.end_frame - window.start_frame
        for offset in range(count):
            global_index = window.start_frame + offset
            progress = offset / count if count > 0 else 1.0
            scheduled.append(
                ScheduledFrame(
                    index=global_index,
                    ts_ms=frames_to_ms(global_index),
                    step_index=window.index,
                    step_frame=offset,
                    step_frames=count,
                    progress=progress,
                )
            )
    frame_count = wins[-1].end_frame
    event_times = tuple((window.seq, window.start_ms) for window in wins)
    return SegmentTiming(
        steps=wins,
        frames=tuple(scheduled),
        frame_count=frame_count,
        duration_ms=frames_to_ms(frame_count),
        event_times_ms=event_times,
    )
