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
    data: tuple[str, ...]


PALETTES: Mapping[str, Palette] = {
    # Mirrors the semantic tokens in src/app/tokens.css so the video and the
    # authoritative SVG stage speak the same colour language.
    "light": Palette(
        paper="#F6F7F9",
        surface="#FFFFFF",
        ink="#0F1419",
        muted="#5B6573",
        border="#E4E6EB",
        accent="#2D6BFF",
        danger="#D8432B",
        success="#1F9D6B",
        data=("#2D6BFF", "#0B6F71", "#8C5A00", "#A23E48", "#5B6573"),
    ),
    "dark": Palette(
        paper="#0B0D10",
        surface="#12151A",
        ink="#F2F4F7",
        muted="#9AA4B2",
        border="#232830",
        accent="#2D6BFF",
        danger="#D8432B",
        success="#1F9D6B",
        data=("#8DB0FF", "#5FD6A6", "#F0B35B", "#F08A9A", "#9AA4B2"),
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
    color: str | None = None  # categorical identity override (data palette)
    shape: str = "rect"
    mono: bool = False
    size: float = 0.0
    arrow: bool = False
    scale: float = 1.0
    align: str = "center"  # left | center | right


def clone_element(element: Element, **changes: Any) -> Element:
    return replace(element, **changes)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _font(size: float) -> float:
    return max(14.0, float(size))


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
    # Leave a compact header strip and a spacious narration strip free.
    return (
        width * 0.04,
        height * 0.135,
        width * 0.96,
        height * 0.825,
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
                size=_font(height * 0.048),
                opacity=0.8,
            )
        )
        return elements

    count = len(items)
    gap = _clamp(width * 0.018, 8.0, 26.0)
    cell = _clamp(
        min((right - left - (count - 1) * gap) / count, (bottom - top) * 0.56),
        28.0,
        164.0,
    )
    total = count * cell + (count - 1) * gap
    x0 = (width - total) / 2 + cell / 2
    y = top + (bottom - top) * 0.52
    value_size = _font(cell * 0.46)
    index_size = _font(cell * 0.32)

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
                y=y + cell / 2 + max(20.0, index_size * 0.95),
                text=str(index),
                role="index",
                mono=True,
                size=index_size,
                opacity=0.85,
            )
        )

    for pointer in pointers:
        index = int(pointer.get("index", 0))
        if index < 0 or index >= count:
            continue
        cx = x0 + index * (cell + gap)
        ptr_size = _font(cell * 0.34)
        label_y = y - cell / 2 - max(30.0, cell * 0.44)
        state = str(pointer.get("state", "active"))
        elements.append(
            Element(
                id=f"ptr-label:{pointer.get('id')}",
                kind="text",
                x=cx,
                y=label_y,
                text=str(pointer.get("label", ""))[:12],
                state=state,
                role="pointer",
                mono=True,
                size=ptr_size,
            )
        )
        elements.append(
            Element(
                id=f"ptr:{pointer.get('id')}",
                kind="line",
                x=cx,
                y=label_y + max(14.0, ptr_size * 0.65),
                x2=cx,
                y2=y - cell / 2 - 4,
                state=state,
                role="pointer",
                arrow=True,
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
                size=_font(height * 0.048),
                opacity=0.8,
            )
        )
        return elements

    count = len(nodes)
    available = right - left
    gap = _clamp(available * 0.038, 26.0, 72.0)
    node_w = _clamp((available - (count - 1) * gap) / count, 34.0, 172.0)
    node_h = _clamp(node_w * 0.62, 28.0, 106.0)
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
                    x=start[0] + node_w / 2 + 12,
                    y=start[1],
                    text="null",
                    role="label",
                    mono=True,
                    size=_font(node_h * 0.34),
                    opacity=0.8,
                    align="left",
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
                    y=position[1] + node_h / 2 + 18,
                    text="unreachable",
                    state="unreachable",
                    role="badge",
                    size=_font(node_h * 0.28),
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
                y=hy - node_h / 2 - 20,
                text="head",
                state="active",
                role="pointer",
                mono=True,
                size=_font(node_h * 0.32),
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
                size=_font(height * 0.042),
                opacity=0.8,
            )
        )
        return elements

    count = len(items)
    if mode == "stack":
        item_w = _clamp(width * 0.36, 120.0, 420.0)
        item_h = _clamp((bottom - top) * 0.14, 28.0, 84.0)
        gap = _clamp(item_h * 0.18, 6.0, 14.0)
        top_y = top + (bottom - top) * 0.30
        value_size = _font(item_h * 0.46)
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
                x=width / 2 + item_w / 2 + 18,
                y=base_y - (count - 1) * (item_h + gap) - item_h / 2,
                text="top",
                role="label",
                mono=True,
                size=_font(item_h * 0.36),
                opacity=0.88,
                align="left",
            )
        )
        del top_y
        return elements

    gap = _clamp(width * 0.015, 8.0, 20.0)
    item_w = _clamp(
        (right - left - (count - 1) * gap) / count, 28.0, 190.0
    )
    item_h = _clamp(item_w * 0.62, 28.0, 100.0)
    total = count * item_w + (count - 1) * gap
    x0 = (width - total) / 2 + item_w / 2
    y = top + (bottom - top) * 0.55
    value_size = _font(item_h * 0.46)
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
            y=y - item_h / 2 - 24,
            text="front",
            role="label",
            mono=True,
            size=_font(item_h * 0.36),
            opacity=0.88,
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
                size=_font(height * 0.048),
                opacity=0.8,
            )
        )
        return elements

    count = len(nodes)
    radius = min(right - left, bottom - top) * 0.41
    center = (width / 2, (top + bottom) / 2)
    node_r = _clamp(min(radius * 0.25, width * 0.05), 18.0, 58.0)
    value_size = _font(node_r * 0.90)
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


def _scheduler(
    scene: Mapping[str, Any], width: int, height: int, theme: str = "light"
) -> list[Element]:
    left, top, right, bottom = _content_box(width, height)
    palette = palette_for(theme)
    elements: list[Element] = []
    x0 = left
    usable = right - left
    makespan = max(1, int(scene.get("makespan", 1)))
    scale = (usable - 8) / makespan
    bar_y = top + height * 0.065
    bar_h = _clamp((bottom - top) * 0.22, 48.0, 108.0)
    label_size = _font(height * 0.034)

    elements.append(
        Element(
            id="sched:title",
            kind="text",
            x=x0,
            y=top + 14,
            text="CPU timeline",
            role="label",
            mono=True,
            size=label_size,
            opacity=0.92,
            align="left",
        )
    )
    elements.append(
        Element(
            id="sched:clock",
            kind="text",
            x=right,
            y=top + 14,
            text=f"time {scene.get('time', 0)}  ·  quantum {scene.get('quantum', 0)}",
            role="label",
            mono=True,
            size=_font(height * 0.032),
            opacity=0.9,
            align="right",
        )
    )
    elements.append(
        Element(
            id="sched:axis",
            kind="line",
            x=x0 + 4,
            y=bar_y + bar_h + 10,
            x2=right - 4,
            y2=bar_y + bar_h + 10,
            role="edge",
            opacity=0.65,
        )
    )
    for index, bar in enumerate(scene.get("gantt") or []):
        start = max(0, int(bar.get("start", 0)))
        end = max(start, int(bar.get("end", start)))
        bar_w = max(10.0, (end - start) * scale)
        elements.append(
            Element(
                id=f"sched:gantt:{index}:{bar.get('pid', 0)}",
                kind="box",
                x=x0 + 4 + start * scale + bar_w / 2,
                y=bar_y + bar_h / 2,
                w=bar_w,
                h=bar_h,
                text=f"P{bar.get('pid', 0)}",
                state=str(bar.get("state", "idle")),
                role="value",
                mono=True,
                size=_font(bar_h * 0.42),
                color=palette.data[(int(bar.get("pid", 1)) - 1) % len(palette.data)],
            )
        )

    ready_y = bar_y + bar_h + height * 0.085
    elements.append(
        Element(
            id="sched:ready-title",
            kind="text",
            x=x0,
            y=ready_y - 20,
            text="Ready queue",
            role="label",
            mono=True,
            size=label_size,
            opacity=0.92,
            align="left",
        )
    )
    ready = scene.get("ready") or []
    ready_w = _clamp(width * 0.056, 50.0, 80.0)
    ready_h = _clamp(height * 0.062, 30.0, 48.0)
    if not ready:
        elements.append(
            Element(
                id="sched:ready-empty",
                kind="text",
                x=x0 + 4,
                y=ready_y + ready_h * 0.5,
                text="empty",
                role="label",
                mono=True,
                size=_font(height * 0.03),
                opacity=0.65,
                align="left",
            )
        )
    for index, pid in enumerate(ready):
        elements.append(
            Element(
                id=f"sched:ready:{pid}",
                kind="box",
                x=x0 + ready_w / 2 + index * (ready_w + 12),
                y=ready_y + ready_h / 2,
                w=ready_w,
                h=ready_h,
                text=f"P{pid}",
                state="active" if scene.get("current") == pid else "idle",
                mono=True,
                size=_font(height * 0.032),
            )
        )

    table_y = ready_y + ready_h + height * 0.09
    elements.append(
        Element(
            id="sched:table-title",
            kind="text",
            x=x0,
            y=table_y - 30,
            text="Processes",
            role="label",
            mono=True,
            size=label_size,
            opacity=0.92,
            align="left",
        )
    )
    processes = scene.get("processes") or []
    columns = 2 if len(processes) > 4 else 1
    card_w = usable / columns - 12
    row_h = _clamp((bottom - table_y) / max(1, (len(processes) + columns - 1) // columns), 42.0, 68.0)
    badge_w = _clamp(width * 0.048, 46.0, 66.0)
    badge_h = _clamp(row_h * 0.70, 28.0, 44.0)
    bar_track_h = _clamp(row_h * 0.38, 14.0, 22.0)
    for index, process in enumerate(processes):
        column = index % columns
        row = index // columns
        cx = x0 + column * (card_w + 16)
        cy = table_y + row * row_h + row_h * 0.35
        pid = int(process.get("id", 0))
        burst = max(1, int(process.get("burst", 1)))
        remaining = max(0, int(process.get("remaining", 0)))
        state = str(process.get("state", "idle"))
        elements.append(
            Element(
                id=f"sched:process:{pid}",
                kind="box",
                x=cx + badge_w / 2,
                y=cy,
                w=badge_w,
                h=badge_h,
                text=f"P{pid}",
                state=state,
                mono=True,
                size=_font(height * 0.030),
            )
        )
        bar_left = cx + badge_w + 16
        bar_avail = max(40.0, card_w - badge_w - 175)
        remaining_w = max(4.0, bar_avail * (remaining / burst))
        elements.append(
            Element(
                id=f"sched:remaining:{pid}",
                kind="box",
                x=bar_left + remaining_w / 2,
                y=cy,
                w=remaining_w,
                h=bar_track_h,
                state=state,
                role="value",
            )
        )
        elements.append(
            Element(
                id=f"sched:remaining-label:{pid}",
                kind="text",
                x=cx + card_w - 86,
                y=cy,
                text=f"{remaining}/{burst}",
                role="label",
                mono=True,
                size=_font(height * 0.030),
                opacity=0.92,
                align="right",
            )
        )
        elements.append(
            Element(
                id=f"sched:phase:{pid}",
                kind="text",
                x=cx + card_w,
                y=cy,
                text=str(process.get("phase", "")),
                state=state,
                role="badge",
                size=_font(height * 0.029),
                align="right",
            )
        )
    return elements


def _paging(
    scene: Mapping[str, Any], width: int, height: int
) -> list[Element]:
    left, top, right, bottom = _content_box(width, height)
    elements: list[Element] = []
    x0 = left
    usable = right - left
    label_size = _font(height * 0.034)
    frames = scene.get("frames") or []
    frame_size = _clamp(min(usable / max(1, len(frames)) * 0.55, 118.0), 36.0, 118.0)
    frame_gap = min(24.0, frame_size * 0.25)
    frame_y = top + height * 0.075

    elements.append(
        Element(
            id="paging:title",
            kind="text",
            x=x0,
            y=top + 14,
            text="Frames",
            role="label",
            mono=True,
            size=label_size,
            opacity=0.92,
            align="left",
        )
    )
    elements.append(
        Element(
            id="paging:hits",
            kind="text",
            x=right - 170,
            y=top + 14,
            text=f"hits {scene.get('hits', 0)}",
            state="found",
            role="badge",
            size=_font(height * 0.030),
            align="right",
        )
    )
    elements.append(
        Element(
            id="paging:faults",
            kind="text",
            x=right,
            y=top + 14,
            text=f"faults {scene.get('faults', 0)}",
            state="unreachable" if int(scene.get("faults", 0)) > 0 else "idle",
            role="badge",
            size=_font(height * 0.030),
            align="right",
        )
    )
    for index, frame in enumerate(frames):
        fx = x0 + index * (frame_size + frame_gap)
        page = frame.get("page")
        elements.append(
            Element(
                id=f"paging:frame:{index}",
                kind="box",
                x=fx + frame_size / 2,
                y=frame_y + frame_size / 2,
                w=frame_size,
                h=frame_size,
                text="empty" if page is None else _format_value(page),
                state=str(frame.get("state", "idle")),
                mono=True,
                size=_font(frame_size * 0.36),
            )
        )
        elements.append(
            Element(
                id=f"paging:frame-label:{index}",
                kind="text",
                x=fx + frame_size / 2,
                y=frame_y + frame_size + 24,
                text=f"frame {index}",
                role="index",
                mono=True,
                size=_font(height * 0.028),
                opacity=0.85,
            )
        )

    references = scene.get("references") or []
    ref_y = frame_y + frame_size + height * 0.14
    cell = _clamp(usable / max(1, len(references)) - 6, 20.0, 56.0)
    gap = 6.0
    total = len(references) * cell + max(0, len(references) - 1) * gap
    strip_x = x0 + max(0, (usable - total) / 2)
    elements.append(
        Element(
            id="paging:ref-title",
            kind="text",
            x=strip_x,
            y=ref_y - cell / 2 - 26,
            text="Reference string",
            role="label",
            mono=True,
            size=label_size,
            opacity=0.92,
            align="left",
        )
    )
    cursor = int(scene.get("cursor", 0))
    for index, page in enumerate(references):
        current = index == cursor - 1
        elements.append(
            Element(
                id=f"paging:ref:{index}",
                kind="box",
                x=strip_x + index * (cell + gap) + cell / 2,
                y=ref_y,
                w=cell,
                h=cell,
                text=_format_value(page),
                state="active" if current else ("visit" if index < cursor else "idle"),
                mono=True,
                size=_font(cell * 0.50),
            )
        )
    last_page = scene.get("lastPage")
    if last_page is not None:
        evicted = scene.get("evicted")
        text = f"last page {_format_value(last_page)}"
        if evicted is not None:
            text += f"  ·  evicted {_format_value(evicted)}"
        elements.append(
            Element(
                id="paging:last-page",
                kind="text",
                x=x0,
                y=ref_y + cell / 2 + 34,
                text=text,
                role="label",
                mono=True,
                size=_font(height * 0.030),
                opacity=0.9,
                align="left",
            )
        )
    return elements


def _btree(scene: Mapping[str, Any], width: int, height: int) -> list[Element]:
    left, top, right, bottom = _content_box(width, height)
    elements: list[Element] = []
    nodes = scene.get("nodes") or []
    if not nodes:
        elements.append(
            Element(
                id="btree:empty",
                kind="text",
                x=width / 2,
                y=(top + bottom) / 2,
                text="empty tree",
                role="label",
                size=_font(height * 0.048),
                opacity=0.8,
            )
        )
        return elements

    by_id = {int(node.get("id", 0)): node for node in nodes}
    root = int(scene.get("root", 0))
    key_width = _clamp(width * 0.048, 38.0, 68.0)
    node_height = _clamp(height * 0.078, 38.0, 62.0)
    level_gap = _clamp((bottom - top) * 0.27, 92.0, 145.0)
    sibling_gap = _clamp(width * 0.022, 20.0, 36.0)

    def node_width(node: Mapping[str, Any]) -> float:
        return max(52.0, len(node.get("keys") or []) * key_width + 12)

    width_memo: dict[int, float] = {}

    def width_of(node_id: int) -> float:
        if node_id in width_memo:
            return width_memo[node_id]
        node = by_id.get(node_id)
        if node is None:
            return 0.0
        own = node_width(node)
        children = node.get("children") or []
        if not children:
            width_memo[node_id] = own
            return own
        child_width = sum(
            width_of(int(child)) + (0 if index == 0 else sibling_gap)
            for index, child in enumerate(children)
        )
        total = max(own, child_width)
        width_memo[node_id] = total
        return total

    placements: dict[int, tuple[float, float, float]] = {}

    def place(node_id: int, start: float, depth: int) -> None:
        node = by_id.get(node_id)
        if node is None:
            return
        total = width_of(node_id)
        own = node_width(node)
        cx = start + total / 2
        cy = top + 40 + depth * level_gap
        placements[node_id] = (cx, cy, own)
        children = node.get("children") or []
        if not children:
            return
        children_width = sum(
            width_of(int(child)) + (0 if index == 0 else sibling_gap)
            for index, child in enumerate(children)
        )
        cursor = start + (total - children_width) / 2
        for index, child in enumerate(children):
            if index > 0:
                cursor += sibling_gap
            place(int(child), cursor, depth + 1)
            cursor += width_of(int(child))

    place(root, left + max(0, (right - left - width_of(root)) / 2), 0)

    label_size = _font(height * 0.034)
    elements.append(
        Element(
            id="btree:title",
            kind="text",
            x=left,
            y=top + 14,
            text="B+ tree index",
            role="label",
            mono=True,
            size=label_size,
            opacity=0.92,
            align="left",
        )
    )
    target = scene.get("target")
    if scene.get("foundKey") is not None:
        elements.append(
            Element(
                id="btree:found",
                kind="text",
                x=right,
                y=top + 14,
                text=f"found {_format_value(scene.get('foundKey'))}",
                state="found",
                role="badge",
                size=_font(height * 0.030),
                align="right",
            )
        )
    elif target is not None:
        elements.append(
            Element(
                id="btree:target",
                kind="text",
                x=right,
                y=top + 14,
                text=f"target {_format_value(target)}",
                role="label",
                mono=True,
                size=_font(height * 0.030),
                opacity=0.9,
                align="right",
            )
        )
    elif scene.get("lastInserted") is not None:
        elements.append(
            Element(
                id="btree:inserted",
                kind="text",
                x=right,
                y=top + 14,
                text=f"inserted {_format_value(scene.get('lastInserted'))}",
                role="label",
                mono=True,
                size=_font(height * 0.030),
                opacity=0.9,
                align="right",
            )
        )

    for edge in scene.get("edges") or []:
        source = int(edge.get("from", -1))
        target_id = int(edge.get("to", -1))
        a = placements.get(source)
        b = placements.get(target_id)
        if a is None or b is None:
            continue
        elements.append(
            Element(
                id=f"btree:edge:{source}->{target_id}",
                kind="line",
                x=a[0],
                y=a[1] + node_height / 2 + 2,
                x2=b[0],
                y2=b[1] - node_height / 2 - 4,
                state=str(edge.get("state", "idle")),
                role="edge",
                arrow=True,
            )
        )

    split = scene.get("lastSplit") or {}
    for node in nodes:
        node_id = int(node.get("id", 0))
        placement = placements.get(node_id)
        if placement is None:
            continue
        cx, cy, own = placement
        keys = node.get("keys") or []
        state = str(node.get("state", "idle"))
        elements.append(
            Element(
                id=f"btree:node:{node_id}",
                kind="box",
                x=cx,
                y=cy,
                w=own,
                h=node_height,
                state=state,
            )
        )
        active_key = scene.get("activeKey") if scene.get("activeNode") == node_id else None
        for index, key in enumerate(keys):
            key_state = (
                "compare"
                if active_key == index
                else state
            )
            elements.append(
                Element(
                    id=f"btree:key:{node_id}:{index}",
                    kind="box",
                    x=cx - own / 2 + 6 + index * key_width + key_width / 2,
                    y=cy,
                    w=key_width,
                    h=node_height - 2,
                    text=_format_value(key),
                    state=key_state,
                    mono=True,
                    size=_font(node_height * 0.40),
                )
            )
        if node_id in {split.get("node"), split.get("sibling")}:
            elements.append(
                Element(
                    id=f"btree:split:{node_id}",
                    kind="text",
                    x=cx,
                    y=cy - node_height / 2 - 12,
                    text="split" if node_id == split.get("node") else "new",
                    state="active",
                    role="badge",
                    size=_font(height * 0.019),
                )
            )
    return elements


def _transactions(
    scene: Mapping[str, Any], width: int, height: int, theme: str = "light"
) -> list[Element]:
    left, top, right, bottom = _content_box(width, height)
    palette = palette_for(theme)
    elements: list[Element] = []
    x0 = left
    usable = right - left
    y0 = top + 12
    label_size = _font(height * 0.034)

    elements.append(
        Element(
            id="txn:title",
            kind="text",
            x=x0,
            y=y0,
            text="Shared variables",
            role="label",
            mono=True,
            size=label_size,
            opacity=0.92,
            align="left",
        )
    )
    serializable = bool(scene.get("serializable", True))
    elements.append(
        Element(
            id="txn:serializable",
            kind="text",
            x=right,
            y=y0,
            text="Serializable" if serializable else "Conflict cycle",
            state="found" if serializable else "unreachable",
            role="badge",
            size=_font(height * 0.030),
            align="right",
        )
    )
    var_w = _clamp(width * 0.11, 96.0, 150.0)
    var_h = _clamp(height * 0.072, 34.0, 54.0)
    for variable in scene.get("variables") or []:
        index = int(variable.get("index", 0))
        vx = x0 + var_w / 2 + index * (var_w + 36)
        elements.append(
            Element(
                id=f"txn:var:{index}",
                kind="box",
                x=vx,
                y=y0 + height * 0.075,
                w=var_w,
                h=var_h,
                text=f"{variable.get('name', 'x')}={_format_value(variable.get('value'))}",
                state="active" if variable.get("lockedBy") is not None else "idle",
                mono=True,
                size=_font(height * 0.030),
            )
        )
        if variable.get("lockedBy") is not None:
            elements.append(
                Element(
                    id=f"txn:lock:{index}",
                    kind="text",
                    x=vx,
                    y=y0 + height * 0.075 + var_h / 2 + 18,
                    text=f"locked by T{variable.get('lockedBy')}",
                    role="badge",
                    state="active",
                    size=_font(height * 0.025),
                )
            )

    schedule = scene.get("schedule") or []
    transactions = scene.get("transactions") or []
    row_step = _clamp(height * 0.095, 54.0, 74.0)
    rows = {int(txn.get("id", 0)): y0 + height * 0.21 + index * row_step for index, txn in enumerate(transactions)}
    actor_w = _clamp(width * 0.054, 48.0, 70.0)
    actor_h = _clamp(height * 0.058, 30.0, 44.0)
    op_w = _clamp(width * 0.080, 68.0, 106.0)
    op_h = _clamp(height * 0.054, 28.0, 40.0)
    for index, txn in enumerate(transactions):
        txn_id = int(txn.get("id", 0))
        y = rows[txn_id]
        color = palette.data[(txn_id - 1) % len(palette.data)]
        elements.append(
            Element(
                id=f"txn:actor:{txn_id}",
                kind="box",
                x=x0 + actor_w / 2,
                y=y,
                w=actor_w,
                h=actor_h,
                text=f"T{txn_id}",
                state="active" if scene.get("active") == txn_id else "idle",
                mono=True,
                size=_font(height * 0.030),
                color=color,
            )
        )
        elements.append(
            Element(
                id=f"txn:status:{txn_id}",
                kind="text",
                x=x0 + actor_w + 16,
                y=y,
                text=str(txn.get("status", "new")),
                state="found" if txn.get("status") == "committed" else "active",
                role="badge",
                size=_font(height * 0.028),
                align="left",
            )
        )
        ops = [op for op in schedule if int(op.get("txn", 0)) == txn_id]
        for op_index, op in enumerate(ops):
            variable = op.get("variable")
            suffix = "" if variable is None else ("x" if int(variable) == 0 else "y")
            text = {
                "read": f"r {suffix}",
                "write": f"w {suffix}",
                "lock": f"lock {suffix}",
                "unlock": f"unlock {suffix}",
                "begin": "begin",
                "commit": "commit",
            }.get(str(op.get("op", "")), str(op.get("op", "")))
            elements.append(
                Element(
                    id=f"txn:op:{txn_id}:{op_index}",
                    kind="box",
                    x=x0 + actor_w + 150 + op_w / 2 + op_index * (op_w + 10),
                    y=y,
                    w=op_w,
                    h=op_h,
                    text=_ellipsize(text, op_w * 0.9, _font(height * 0.026)),
                    state="idle",
                    mono=True,
                    size=_font(height * 0.026),
                    color=color,
                )
            )

    schedule_y = y0 + height * 0.21 + max(2, len(transactions)) * row_step + 18
    elements.append(
        Element(
            id="txn:schedule-title",
            kind="text",
            x=x0,
            y=schedule_y - 24,
            text="Interleaved schedule",
            role="label",
            mono=True,
            size=label_size,
            opacity=0.92,
            align="left",
        )
    )
    sched_w = _clamp(width * 0.044, 38.0, 56.0)
    sched_h = _clamp(height * 0.056, 28.0, 42.0)
    for index, op in enumerate(schedule):
        variable = op.get("variable")
        suffix = "" if variable is None else ("x" if int(variable) == 0 else "y")
        short = {
            "read": f"r{suffix}",
            "write": f"w{suffix}",
            "lock": f"L{suffix}",
            "unlock": f"U{suffix}",
            "begin": "B",
            "commit": "C",
        }.get(str(op.get("op", "")), "?")
        elements.append(
            Element(
                id=f"txn:sched:{index}",
                kind="box",
                x=x0 + sched_w / 2 + index * (sched_w + 8),
                y=schedule_y + sched_h / 2,
                w=sched_w,
                h=sched_h,
                text=short,
                state="active" if index == len(schedule) - 1 else "idle",
                mono=True,
                size=_font(height * 0.026),
                color=palette.data[(int(op.get("txn", 1)) - 1) % len(palette.data)],
            )
        )

    conflicts = scene.get("conflicts") or []
    if conflicts:
        text = "conflicts: " + "  ".join(
            f"T{conflict.get('from')}→T{conflict.get('to')} "
            f"{'x' if int(conflict.get('variable', 0)) == 0 else 'y'}"
            for conflict in conflicts[:3]
        )
        state = "unreachable"
    else:
        text = "conflict graph has no cycle"
        state = "found"
    elements.append(
        Element(
            id="txn:conflicts",
            kind="text",
            x=x0,
            y=schedule_y + sched_h + 30,
            text=_ellipsize(text, usable, _font(height * 0.028)),
            state=state,
            role="badge",
            size=_font(height * 0.028),
            align="left",
        )
    )
    return elements


def scene_geometry(
    scene: Mapping[str, Any], width: int, height: int, theme: str = "light"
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
    if kind == "Scheduler":
        return _scheduler(scene, width, height, theme)
    if kind == "Paging":
        return _paging(scene, width, height)
    if kind == "BTree":
        return _btree(scene, width, height)
    if kind == "Transactions":
        return _transactions(scene, width, height, theme)
    return []
