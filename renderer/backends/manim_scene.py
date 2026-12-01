"""Manim scene that consumes the shared FramePlan.

Imported only by the Manim driver (never by the service when Manim is absent).
One `wait(1/fps)` per planned frame: Manim renders the still, and the driver
writes an MP4. The service then transcodes that MP4 to the one canonical codec
parameter set used by cached segments.
"""

from __future__ import annotations

from typing import Any

from manim import (  # type: ignore[import-not-found]
    Arrow,
    Circle,
    Line,
    Rectangle,
    Scene,
    Text,
    config,
)

FONT_UI = "Inter"
FONT_MONO = "JetBrains Mono"


def _to_manim(x: float, y: float, width: float, height: float) -> list[float]:
    frame_width = float(config.frame_width)
    frame_height = float(config.frame_height)
    return [
        (x / width - 0.5) * frame_width,
        (0.5 - y / height) * frame_height,
        0.0,
    ]


def _text(content: str, size: float, mono: bool, color: str) -> Text:
    font = FONT_MONO if mono else FONT_UI
    try:
        return Text(content, font=font, font_size=max(6.0, size * 0.55), color=color)
    except Exception:  # pragma: no cover - missing font fallback
        return Text(content, font_size=max(6.0, size * 0.55), color=color)


class PlannedScene(Scene):  # type: ignore[misc]
    def __init__(self, data: dict[str, Any], **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self.data = data

    def _frame_mobjects(self, frame: dict[str, Any]) -> list[Any]:
        data = self.data
        width = float(data["width"])
        height = float(data["height"])
        palette = data["palette"]
        unit = float(config.frame_width) / width
        mobjects: list[Any] = []
        for element in frame["elements"]:
            kind = element["kind"]
            opacity = max(0.0, min(1.0, float(element.get("opacity", 1.0))))
            state = str(element.get("state", "idle"))
            scale = float(element.get("scale", 1.0))
            if element.get("role") in {"pointer", "badge"}:
                color = palette["accent"] if element.get("role") == "pointer" else palette["danger"]
            elif state in {"active", "compare", "swap", "visit"}:
                color = palette["accent"]
            elif state in {"sorted", "found"}:
                color = palette["success"]
            elif state == "unreachable":
                color = palette["danger"]
            elif state in {"dimmed"} or element.get("role") in {"index", "label"}:
                color = palette["muted"]
            else:
                color = palette["ink"]

            if kind == "line":
                start = _to_manim(
                    float(element["x"]), float(element["y"]), width, height
                )
                end = _to_manim(
                    float(element["x2"]), float(element["y2"]), width, height
                )
                if element.get("arrow"):
                    obj: Any = Arrow(
                        start,
                        end,
                        buff=0,
                        stroke_width=max(1.0, 2.0 * unit * 2),
                        color=color,
                        max_tip_length_to_length_ratio=0.18,
                    )
                else:
                    obj = Line(
                        start,
                        end,
                        stroke_width=max(1.0, 2.0 * unit * 2),
                        color=color,
                    )
                obj.set_stroke(opacity=opacity)
                mobjects.append(obj)
                continue

            if kind in {"box", "circle"}:
                box_w = float(element.get("w", 0.0)) * scale * unit
                box_h = float(element.get("h", 0.0)) * scale * unit
                center = _to_manim(
                    float(element["x"]), float(element["y"]), width, height
                )
                if kind == "circle":
                    obj = Circle(radius=max(0.01, box_w / 2), color=color)
                else:
                    obj = Rectangle(
                        width=max(0.01, box_w), height=max(0.01, box_h), color=color
                    )
                obj.move_to(center)
                obj.set_fill(palette["surface"], opacity=opacity * 0.9)
                obj.set_stroke(color, width=max(1.0, (2 if state != "idle" else 1) * unit * 2), opacity=opacity)
                mobjects.append(obj)
                text = element.get("text")
                if text:
                    label = _text(
                        str(text),
                        float(element.get("size", 12.0)) * scale,
                        bool(element.get("mono")),
                        color,
                    )
                    label.move_to(center)
                    label.set_opacity(opacity)
                    mobjects.append(label)
                continue

            if kind == "text" and element.get("text"):
                label = _text(
                    str(element["text"]),
                    float(element.get("size", 12.0)) * scale,
                    bool(element.get("mono")),
                    color,
                )
                label.move_to(
                    _to_manim(
                        float(element["x"]), float(element["y"]), width, height
                    )
                )
                label.set_opacity(opacity)
                mobjects.append(label)
        return mobjects

    def _header_mobjects(self, frame: dict[str, Any]) -> list[Any]:
        data = self.data
        width = float(data["width"])
        height = float(data["height"])
        palette = data["palette"]
        provenance = data.get("provenance") or {}
        label = str(provenance.get("label", "Unverified"))
        ok = bool(provenance.get("validationOk", False))
        header = _text(
            f"TraceViz Cinema  ·  {label}",
            height * 0.026,
            False,
            palette["ink"] if ok else palette["danger"],
        )
        header.move_to(_to_manim(width * 0.28, height * 0.05, width, height))
        meta = _text(
            f"{provenance.get('template', '')}  ·  {provenance.get('runId', '')}  ·  authoritative: svg",
            height * 0.017,
            False,
            palette["muted"],
        )
        meta.move_to(_to_manim(width * 0.32, height * 0.09, width, height))
        mobjects: list[Any] = [header, meta]
        caption = str(frame.get("caption", ""))
        if caption:
            note = _text(caption[:180], height * 0.02, False, palette["muted"])
            note.move_to(_to_manim(width / 2, height * 0.93, width, height))
            mobjects.append(note)
        if not ok:
            warning = _text("UNVERIFIED", height * 0.05, False, palette["danger"])
            warning.move_to(_to_manim(width / 2, height * 0.28, width, height))
            warning.set_opacity(0.45)
            mobjects.append(warning)
        return mobjects

    def construct(self) -> None:
        data = self.data
        self.camera.background_color = data["palette"]["paper"]
        fps = float(data.get("fps", 30))
        for frame in data["frames"]:
            mobjects = self._header_mobjects(frame) + self._frame_mobjects(frame)
            if mobjects:
                self.add(*mobjects)
            self.wait(1.0 / fps)
            if mobjects:
                self.remove(*mobjects)


def build_scene(data: dict[str, Any]) -> PlannedScene:
    return PlannedScene(data)
