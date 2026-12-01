"""Pixel layouts for ArrayRow, LinkedList, StackQueue and Graph.

Element ids are stable across frames so the planner can interpolate by
identity (``cell:3``, ``node:a``, ``item:x``, ``edge:a->b#0``). Values change
by snapping text; only position/scale/opacity animate.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from typing import Any, Mapping, Sequence

from ..schemas import TemplateKind


@dataclass(frozen=True)
class Palette:
    paper: str
    surface: str
    ink: str
    muted: str
    border: str
    accent: str
    danger: str
    success: str


PALETTES: Mapping[str, Palette] = {
    # Warm off-white paper, near-black ink, one vermilion signal (DESIGN.md).
    "light": Palette(
        paper="#F6F2E9",
        surface="#FBF8F1",
        ink="#1E1B16",
        muted="#6B655B",
        border="#C9C2B4",
        accent="#C8401C",
        danger="#A32020",
        success="#2F6B3A",
    ),
    "dark": Palette(
        paper="#161514",
        surface="#1E1C19",
        ink="#EDE8DE",
        muted="#9A9388",
        border="#4A463F",
        accent="#F26B3A",
        danger="#E45757",
        success="#6FBF7B",
    ),
}


def palette_for(theme: str) -> Palette:
    return PALETTES.get(theme, PALETTES["light"])


@dataclass(frozen=True)
class Element:
    """A single draw op.

    ``box``/``circle``/``text`` use ``x``/``y`` as the centre. ``line`` uses
    ``x``/``y`` -> ``x2``/``y2``. ``w``/``h`` are the resting size; animation
    scales around the centre rather than animating size itself.
    """

    id: str
    kind: str  # box | circle | text | line
    x: float
    y: float
    w: float = 0.0
    h: float = 0.0
    x2: float = 0.0
    y2: float = 0.0
    text: str | None = None
    state: str = "idle"
    opacity: float = 1.0
    role: str = "value"  # value | index | label | pointer | edge | badge
    shape: str = "rect"
    mono: bool = False
    size: float = 0.0
    arrow: bool = False
    scale: float = 1.0


def clone_element(element: Element, **changes: Any) -> Element:
    return replace(element, **changes)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _font(size: float) -> float:
    return max(7.0, float(size))


def _format_value(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, float):
        if value.is_integer():
            return str(int(value))
        return f"{value:.3g}"
    return str(value)


def _ellipsize(text: str, width: float, size: float) -> str:
    if size <= 0 or width <= 0:
        return text
    max_chars = max(1, int(width / (size * 0.62)))
    if len(text) <= max_chars:
        return text
    if max_chars <= 3:
        return text[:max_chars]
    return text[: max_chars - 3] + "..."


def _trim(
    start: tuple[float, float], end: tuple[float, float], amount: float
) -> tuple[float, float]:
    dx = end[0] - start[0]
    dy = end[1] - start[1]
    length = math.hypot(dx, dy)
    if length == 0 or amount <= 0:
        return start
    ratio = min(amount, length) / length
    return start[0] + dx * ratio, start[1] + dy * ratio


def _content_box(width: int, height: int) -> tuple[float, float, float, float]:
    # Leave a header strip and a narration strip free.
    return (
        width * 0.07,
        height * 0.22,
        width * 0.93,
        height * 0.80,
    )


def _array_row(scene: Mapping[str, Any], width: int, height: int) -> list[Element]:
    items: Sequence[Mapping[str, Any]] = scene.get("items") or []
    pointers: Sequence[Mapping[str, Any]] = scene.get("pointers") or []
    left, top, right, bottom = _content_box(width, height)
    elements: list[Element] = []
    if not items:
        elements.append(
            Element(
                id="array:empty",
                kind="text",
                x=width / 2,
                y=(top + bottom) / 2,
                text="empty array",
                role="label",
                size=_font(height * 0.035),
                opacity=0.8,
            )
        )
        return elements

    count = len(items)
    gap = _clamp(width * 0.012, 4.0, 12.0)
    cell = _clamp(
        min((right - left - (count - 1) * gap) / count, (bottom - top) * 0.62),
        14.0,
        64.0,
    )
    total = count * cell + (count - 1) * gap
    x0 = (width - total) / 2 + cell / 2
    y = top + (bottom - top) * 0.52
    value_size = _font(cell * 0.40)
    index_size = _font(cell * 0.26)

    for item in items:
        index = int(item.get("index", 0))
        cx = x0 + index * (cell + gap)
        value = _ellipsize(
            _format_value(item.get("value")), cell * 0.9, value_size
        )
        elements.append(
            Element(
                id=f"cell:{index}",
                kind="box",
                x=cx,
                y=y,
                w=cell,
                h=cell,
                text=value,
                state=str(item.get("state", "idle")),
                mono=True,
                size=value_size,
                role="value",
            )
        )
        elements.append(
            Element(
                id=f"index:{index}",
                kind="text",
                x=cx,
                y=y + cell / 2 + index_size * 0.9,
                text=str(index),
                role="index",
                mono=True,
                size=index_size,
                opacity=0.75,
            )
        )

    for pointer in pointers:
        index = int(pointer.get("index", 0))
        if index < 0 or index >= count:
            continue
        cx = x0 + index * (cell + gap)
        label_y = y - cell / 2 - max(10.0, cell * 0.32)
        state = str(pointer.get("state", "active"))
        elements.append(
            Element(
                id=f"ptr-label:{pointer.get('id')}",
                kind="text",
                x=cx,
                y=label_y,
                text=str(pointer.get("label", ""))[:8],
                state=state,
                role="pointer",
                mono=True,
                size=_font(cell * 0.28),
            )
        )
        elements.append(
            Element(
                id=f"ptr:{pointer.get('id')}",
                kind="line",
                x=cx,
                y=label_y + 4,
                x2=cx,
                y2=y - cell / 2 - 2,
                state=state,
                role="pointer",
            )
        )
    return elements


def _linked_list(
    scene: Mapping[str, Any], width: int, height: int
) -> list[Element]:
    nodes: Sequence[Mapping[str, Any]] = scene.get("nodes") or []
    left, top, right, bottom = _content_box(width, height)
    elements: list[Element] = []
    if not nodes:
        elements.append(
            Element(
                id="list:empty",
                kind="text",
                x=width / 2,
                y=(top + bottom) / 2,
                text="empty list",
                role="label",
                size=_font(height * 0.035),
                opacity=0.8,
            )
        )
        return elements

    count = len(nodes)
    available = right - left
    gap = _clamp(available * 0.03, 16.0, 44.0)
    node_w = _clamp((available - (count - 1) * gap) / count, 18.0, 80.0)
    node_h = _clamp(node_w * 0.62, 16.0, 44.0)
    total = count * node_w + (count - 1) * gap
    x0 = (width - total) / 2 + node_w / 2
    y = top + (bottom - top) * 0.48
    value_size = _font(node_h * 0.48)
    positions: dict[str, tuple[float, float]] = {}
    for index, node in enumerate(nodes):
        node_id = str(node.get("id", index))
        positions[node_id] = (x0 + index * (node_w + gap), y)

    # Edges first so nodes draw on top.
    for node in nodes:
        node_id = str(node.get("id", ""))
        target = node.get("next")
        start = positions.get(node_id)
        if start is None:
            continue
        unreachable = bool(node.get("unreachable", False))
        if target is not None and str(target) in positions:
            end = positions[str(target)]
            a = _trim(start, end, node_w / 2 + 2)
            b = _trim(end, start, node_w / 2 + 5)
            elements.append(
                Element(
                    id=f"arrow:{node_id}",
                    kind="line",
                    x=a[0],
                    y=a[1],
                    x2=b[0],
                    y2=b[1],
                    state="dimmed" if unreachable else "idle",
                    role="edge",
                    arrow=True,
                )
            )
        elif target is None:
            elements.append(
                Element(
                    id=f"null:{node_id}",
                    kind="text",
                    x=start[0] + node_w / 2 + 20,
                    y=start[1],
                    text="null",
                    role="label",
                    mono=True,
                    size=_font(node_h * 0.30),
                    opacity=0.7,
                )
            )

    for node in nodes:
        node_id = str(node.get("id", ""))
        position = positions.get(node_id)
        if position is None:
            continue
        unreachable = bool(node.get("unreachable", False))
        elements.append(
            Element(
                id=f"node:{node_id}",
                kind="box",
                x=position[0],
                y=position[1],
                w=node_w,
                h=node_h,
                text=_ellipsize(
                    _format_value(node.get("value")), node_w * 0.88, value_size
                ),
                state="unreachable" if unreachable else str(node.get("state", "idle")),
                mono=True,
                size=value_size,
            )
        )
        if unreachable:
            elements.append(
                Element(
                    id=f"unreachable:{node_id}",
                    kind="text",
                    x=position[0],
                    y=position[1] + node_h / 2 + 12,
                    text="unreachable",
                    state="unreachable",
                    role="badge",
                    size=_font(node_h * 0.26),
                )
            )

    head = scene.get("head")
    if head is not None and str(head) in positions:
        hx, hy = positions[str(head)]
        elements.append(
            Element(
                id="ptr:head",
                kind="text",
                x=hx,
                y=hy - node_h / 2 - 12,
                text="head",
                state="active",
                role="pointer",
                mono=True,
                size=_font(node_h * 0.30),
            )
        )
    return elements


def _stack_queue(
    scene: Mapping[str, Any], width: int, height: int
) -> list[Element]:
    items: Sequence[Mapping[str, Any]] = scene.get("items") or []
    mode = "queue" if scene.get("mode") == "queue" else "stack"
    left, top, right, bottom = _content_box(width, height)
    elements: list[Element] = []
    if not items:
        elements.append(
            Element(
                id="container:empty",
                kind="text",
                x=width / 2,
                y=(top + bottom) / 2,
                text="empty queue" if mode == "queue" else "empty stack",
                role="label",
                size=_font(height * 0.035),
                opacity=0.8,
            )
        )
        return elements

    count = len(items)
    if mode == "stack":
        item_w = _clamp(width * 0.28, 56.0, 170.0)
        item_h = _clamp((bottom - top) * 0.11, 18.0, 46.0)
        gap = _clamp(item_h * 0.20, 4.0, 10.0)
        top_y = top + (bottom - top) * 0.30
        value_size = _font(item_h * 0.45)
        base_y = bottom
        for index, item in enumerate(items):
            item_id = str(item.get("id", index))
            cy = base_y - index * (item_h + gap) - item_h / 2
            elements.append(
                Element(
                    id=f"item:{item_id}",
                    kind="box",
                    x=width / 2,
                    y=cy,
                    w=item_w,
                    h=item_h,
                    text=_ellipsize(
                        _format_value(item.get("value")), item_w * 0.88, value_size
                    ),
                    state=str(item.get("state", "idle")),
                    mono=True,
                    size=value_size,
                )
            )
        last = items[-1]
        elements.append(
            Element(
                id=f"end:{last.get('id', count - 1)}",
                kind="text",
                x=width / 2 + item_w / 2 + 22,
                y=base_y - (count - 1) * (item_h + gap) - item_h / 2,
                text="top",
                role="label",
                mono=True,
                size=_font(item_h * 0.32),
                opacity=0.8,
            )
        )
        # Keep the layout anchored: top_y is intentionally unused but documents
        # that the stack grows upward from the baseline.
        del top_y
        return elements

    gap = _clamp(width * 0.012, 4.0, 10.0)
    item_w = _clamp(
        (right - left - (count - 1) * gap) / count, 14.0, 120.0
    )
    item_h = _clamp(item_w * 0.60, 14.0, 48.0)
    total = count * item_w + (count - 1) * gap
    x0 = (width - total) / 2 + item_w / 2
    y = top + (bottom - top) * 0.55
    value_size = _font(item_h * 0.45)
    for index, item in enumerate(items):
        item_id = str(item.get("id", index))
        elements.append(
            Element(
                id=f"item:{item_id}",
                kind="box",
                x=x0 + index * (item_w + gap),
                y=y,
                w=item_w,
                h=item_h,
                text=_ellipsize(
                    _format_value(item.get("value")), item_w * 0.88, value_size
                ),
                state=str(item.get("state", "idle")),
                mono=True,
                size=value_size,
            )
        )
    elements.append(
        Element(
            id=f"end:{items[0].get('id', 0)}",
            kind="text",
            x=x0,
            y=y - item_h / 2 - 14,
            text="front",
            role="label",
            mono=True,
            size=_font(item_h * 0.32),
            opacity=0.8,
        )
    )
    return elements


def _graph(scene: Mapping[str, Any], width: int, height: int) -> list[Element]:
    nodes: Sequence[Mapping[str, Any]] = scene.get("nodes") or []
    edges: Sequence[Mapping[str, Any]] = scene.get("edges") or []
    left, top, right, bottom = _content_box(width, height)
    elements: list[Element] = []
    if not nodes:
        elements.append(
            Element(
                id="graph:empty",
                kind="text",
                x=width / 2,
                y=(top + bottom) / 2,
                text="empty graph",
                role="label",
                size=_font(height * 0.035),
                opacity=0.8,
            )
        )
        return elements

    count = len(nodes)
    radius = min(right - left, bottom - top) * 0.38
    center = (width / 2, (top + bottom) / 2)
    node_r = _clamp(min(radius * 0.20, width * 0.035), 10.0, 30.0)
    value_size = _font(node_r * 0.85)
    positions: dict[str, tuple[float, float]] = {}
    for index, node in enumerate(nodes):
        angle = (
            0.0
            if count <= 1
            else (math.tau * index / count) - math.pi / 2
        )
        positions[str(node.get("id", index))] = (
            center[0] + (0.0 if count <= 1 else radius * math.cos(angle)),
            center[1] + (0.0 if count <= 1 else radius * math.sin(angle)),
        )

    for index, edge in enumerate(edges):
        source = str(edge.get("from", ""))
        target = str(edge.get("to", ""))
        if source == target or source not in positions or target not in positions:
            continue
        start = positions[source]
        end = positions[target]
        a = _trim(start, end, node_r + 2)
        b = _trim(end, start, node_r + 5)
        elements.append(
            Element(
                id=f"edge:{source}->{target}#{index}",
                kind="line",
                x=a[0],
                y=a[1],
                x2=b[0],
                y2=b[1],
                state=str(edge.get("state", "idle")),
                role="edge",
                arrow=True,
            )
        )

    for node in nodes:
        node_id = str(node.get("id", ""))
        position = positions.get(node_id)
        if position is None:
            continue
        elements.append(
            Element(
                id=f"node:{node_id}",
                kind="circle",
                x=position[0],
                y=position[1],
                w=node_r * 2,
                h=node_r * 2,
                text=_ellipsize(
                    _format_value(node.get("label", node_id)),
                    node_r * 1.7,
                    value_size,
                ),
                state=str(node.get("state", "idle")),
                mono=True,
                size=value_size,
            )
        )
    return elements


def scene_geometry(
    scene: Mapping[str, Any], width: int, height: int
) -> list[Element]:
    kind: TemplateKind | str = scene.get("kind", "ArrayRow")
    if kind == "ArrayRow":
        return _array_row(scene, width, height)
    if kind == "LinkedList":
        return _linked_list(scene, width, height)
    if kind == "StackQueue":
        return _stack_queue(scene, width, height)
    if kind == "Graph":
        return _graph(scene, width, height)
    return []
