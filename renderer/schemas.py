"""Pydantic mirrors of the CinemaScript contract (src/cinema/types.ts).

Everything the renderer accepts is schema-limited here: fixed 30 fps, bounded
canvas, bounded scene sizes, bounded narration/payloads, and a bounded total
request size. Extra keys are rejected so unknown semantics cannot silently
reach the renderer.
"""

from __future__ import annotations

import json
from typing import Annotated, Any, Literal, TypeAlias, Union

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from .canon import canonical_json

SCHEMA_VERSION = "cinema/v1"
FPS = 30

MAX_FRAMES = 512
MAX_ARRAY_ITEMS = 512
MAX_POINTERS = 128
MAX_LINKED_NODES = 512
MAX_STACK_ITEMS = 512
MAX_GRAPH_NODES = 512
MAX_GRAPH_EDGES = 2_048
MAX_CHANGED_IDS = 256
MAX_PAYLOAD_BYTES = 32 * 1024
MAX_SCRIPT_BYTES = 8 * 1024 * 1024
MAX_FRAME_DURATION_MS = 60_000
MAX_TOTAL_DURATION_MS = 10 * 60_000
MAX_SCENE_STRING = 256
MAX_NARRATION = 2_000

EventType: TypeAlias = Literal[
    "compare",
    "swap",
    "read",
    "write",
    "mark_sorted",
    "set_range",
    "probe",
    "found",
    "not_found",
    "enqueue",
    "dequeue",
    "visit",
    "discover",
    "checkpoint",
    "call",
    "return",
    "alloc",
    "set_next",
    "set_head",
    "read_next",
    "read_value",
    "push",
    "pop",
]
TemplateKind: TypeAlias = Literal[
    "ArrayRow",
    "LinkedList",
    "StackQueue",
    "Graph",
    "Scheduler",
    "Paging",
    "BTree",
    "Transactions",
]
PrimitiveState: TypeAlias = Literal[
    "idle",
    "active",
    "compare",
    "swap",
    "visit",
    "sorted",
    "found",
    "unreachable",
    "dimmed",
]
RecipeKind: TypeAlias = Literal[
    "none", "lift", "arc", "pulse", "fade", "shift", "reassign"
]
Theme: TypeAlias = Literal["light", "dark"]
CellValue: TypeAlias = Union[int, float, str, None]

SceneString = Annotated[str, StringConstraints(min_length=1, max_length=MAX_SCENE_STRING)]
SegmentKey = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]
AssetId = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{32}$")]

_MODEL = ConfigDict(extra="forbid")


class CinemaCanvas(BaseModel):
    model_config = _MODEL

    width: int = Field(ge=64, le=3_840)
    height: int = Field(ge=64, le=2_160)
    fps: Literal[30]

    @field_validator("width", "height")
    @classmethod
    def _even(cls, value: int) -> int:
        if value % 2 != 0:
            raise ValueError("canvas dimensions must be even for yuv420p")
        return value


class CinemaEvent(BaseModel):
    model_config = _MODEL

    type: EventType
    payload: dict[str, Any] = Field(default_factory=dict)

    @field_validator("payload")
    @classmethod
    def _payload_size(cls, value: dict[str, Any]) -> dict[str, Any]:
        if len(value) > 64:
            raise ValueError("event payload has too many keys")
        for key in value:
            if len(key) > 64:
                raise ValueError("event payload key too long")
        try:
            encoded = json.dumps(
                value, separators=(",", ":"), ensure_ascii=False, allow_nan=False
            ).encode("utf-8")
        except (TypeError, ValueError) as exc:  # pragma: no cover - defensive
            raise ValueError(f"event payload is not JSON: {exc}") from exc
        if len(encoded) > MAX_PAYLOAD_BYTES:
            raise ValueError("event payload exceeds 32 KiB")
        return value


class CinemaRecipe(BaseModel):
    """``Pick<Recipe, "kind" | "durationMs" | "easing">``."""

    model_config = _MODEL

    kind: RecipeKind
    durationMs: int = Field(ge=0, le=MAX_FRAME_DURATION_MS)
    easing: str = Field(min_length=1, max_length=120)


class ArrayItemView(BaseModel):
    model_config = _MODEL

    index: int = Field(ge=0, le=100_000)
    value: CellValue = None
    state: PrimitiveState


class ArrayPointerView(BaseModel):
    model_config = _MODEL

    id: SceneString
    label: Annotated[str, StringConstraints(max_length=32)]
    index: int = Field(ge=0, le=100_000)
    state: PrimitiveState


class ArrayScene(BaseModel):
    model_config = _MODEL

    kind: Literal["ArrayRow"]
    items: list[ArrayItemView] = Field(default_factory=list, max_length=MAX_ARRAY_ITEMS)
    pointers: list[ArrayPointerView] = Field(
        default_factory=list, max_length=MAX_POINTERS
    )


class LinkedListNodeView(BaseModel):
    model_config = _MODEL

    id: SceneString
    value: CellValue = None
    next: SceneString | None = None
    unreachable: bool = False
    state: PrimitiveState


class LinkedListScene(BaseModel):
    model_config = _MODEL

    kind: Literal["LinkedList"]
    nodes: list[LinkedListNodeView] = Field(
        default_factory=list, max_length=MAX_LINKED_NODES
    )
    head: SceneString | None = None


class StackQueueItemView(BaseModel):
    model_config = _MODEL

    id: SceneString
    value: CellValue = None
    state: PrimitiveState


class StackQueueScene(BaseModel):
    model_config = _MODEL

    kind: Literal["StackQueue"]
    mode: Literal["stack", "queue"]
    items: list[StackQueueItemView] = Field(
        default_factory=list, max_length=MAX_STACK_ITEMS
    )


class GraphNodeView(BaseModel):
    model_config = _MODEL

    id: SceneString
    label: Annotated[str, StringConstraints(max_length=MAX_SCENE_STRING)]
    state: PrimitiveState


class GraphEdgeView(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    from_: SceneString = Field(alias="from")
    to: SceneString
    state: PrimitiveState


class GraphScene(BaseModel):
    model_config = _MODEL

    kind: Literal["Graph"]
    nodes: list[GraphNodeView] = Field(default_factory=list, max_length=MAX_GRAPH_NODES)
    edges: list[GraphEdgeView] = Field(
        default_factory=list, max_length=MAX_GRAPH_EDGES
    )


SchedulerPhase: TypeAlias = Literal["new", "ready", "running", "done"]


class SchedulerProcessView(BaseModel):
    model_config = _MODEL

    id: int = Field(ge=1, le=10_000)
    arrival: int = Field(ge=0, le=1_000_000)
    burst: int = Field(ge=0, le=1_000_000)
    remaining: int = Field(ge=0, le=1_000_000)
    phase: SchedulerPhase
    state: PrimitiveState


class GanttBarView(BaseModel):
    model_config = _MODEL

    id: SceneString
    pid: int = Field(ge=1, le=10_000)
    start: int = Field(ge=0, le=1_000_000)
    end: int = Field(ge=0, le=1_000_000)
    state: PrimitiveState


class SchedulerScene(BaseModel):
    model_config = _MODEL

    kind: Literal["Scheduler"]
    time: int = Field(ge=0, le=1_000_000)
    quantum: int = Field(ge=0, le=1_000_000)
    processes: list[SchedulerProcessView] = Field(
        default_factory=list, max_length=32
    )
    ready: list[int] = Field(default_factory=list, max_length=32)
    current: int | None = None
    gantt: list[GanttBarView] = Field(default_factory=list, max_length=512)
    completed: list[int] = Field(default_factory=list, max_length=32)
    makespan: int = Field(ge=0, le=1_000_000)


class PagingFrameView(BaseModel):
    model_config = _MODEL

    index: int = Field(ge=0, le=64)
    page: int | None = Field(default=None, ge=0, le=1_000_000)
    state: PrimitiveState


class PagingScene(BaseModel):
    model_config = _MODEL

    kind: Literal["Paging"]
    frames: list[PagingFrameView] = Field(default_factory=list, max_length=64)
    references: list[int] = Field(default_factory=list, max_length=512)
    cursor: int = Field(ge=0, le=512)
    hits: int = Field(ge=0, le=1_000_000)
    faults: int = Field(ge=0, le=1_000_000)
    lastPage: int | None = None
    evicted: int | None = None
    lastFrame: int | None = None


class BTreeNodeView(BaseModel):
    model_config = _MODEL

    id: int = Field(ge=0, le=10_000)
    keys: list[int] = Field(default_factory=list, max_length=64)
    children: list[int] = Field(default_factory=list, max_length=64)
    leaf: bool
    state: PrimitiveState
    activeKey: int | None = None


class BTreeEdgeView(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    from_: int = Field(alias="from")
    to: int
    state: PrimitiveState


class BTreeSplitView(BaseModel):
    model_config = _MODEL

    node: int
    sibling: int
    promoted: int


class BTreeScene(BaseModel):
    model_config = _MODEL

    kind: Literal["BTree"]
    root: int = Field(ge=0, le=10_000)
    nodes: list[BTreeNodeView] = Field(default_factory=list, max_length=512)
    edges: list[BTreeEdgeView] = Field(default_factory=list, max_length=512)
    activeNode: int | None = None
    activeKey: int | None = None
    activeChild: int | None = None
    foundKey: int | None = None
    target: int | None = None
    lastInserted: int | None = None
    lastSplit: BTreeSplitView | None = None
    visited: list[int] = Field(default_factory=list, max_length=512)


class VariableView(BaseModel):
    model_config = _MODEL

    index: int = Field(ge=0, le=16)
    name: SceneString
    value: int
    lockedBy: int | None = None


class TransactionOpView(BaseModel):
    model_config = _MODEL

    txn: int = Field(ge=1, le=1_000)
    op: Literal["begin", "read", "write", "lock", "unlock", "commit"]
    variable: int | None = None
    value: int | None = None


class TransactionParticipantView(BaseModel):
    model_config = _MODEL

    id: int = Field(ge=1, le=1_000)
    status: Literal["new", "active", "committed"]
    reads: int = Field(ge=0, le=1_000)
    writes: int = Field(ge=0, le=1_000)
    locks: list[int] = Field(default_factory=list, max_length=16)


class ConflictView(BaseModel):
    model_config = _MODEL

    from_: int = Field(alias="from")
    to: int
    variable: int


class TransactionsScene(BaseModel):
    model_config = _MODEL

    kind: Literal["Transactions"]
    variables: list[VariableView] = Field(default_factory=list, max_length=16)
    transactions: list[TransactionParticipantView] = Field(
        default_factory=list, max_length=32
    )
    active: int | None = None
    schedule: list[TransactionOpView] = Field(default_factory=list, max_length=512)
    conflicts: list[ConflictView] = Field(default_factory=list, max_length=256)
    serializable: bool
    lastOp: TransactionOpView | None = None


SceneView: TypeAlias = Annotated[
    Union[
        ArrayScene,
        LinkedListScene,
        StackQueueScene,
        GraphScene,
        SchedulerScene,
        PagingScene,
        BTreeScene,
        TransactionsScene,
    ],
    Field(discriminator="kind"),
]


class CinemaFrame(BaseModel):
    model_config = _MODEL

    seq: int = Field(ge=0)
    startMs: int = Field(ge=0, le=3_600_000)
    # The first frame of a segment is the state before the segment, so it may
    # carry durationMs = 0; event frames still need positive durations in the
    # timing plan.
    durationMs: int = Field(ge=0, le=MAX_FRAME_DURATION_MS)
    scene: SceneView
    event: CinemaEvent | None = None
    recipe: CinemaRecipe
    narration: Annotated[str, StringConstraints(max_length=MAX_NARRATION)]
    changedIds: list[SceneString] = Field(
        default_factory=list, max_length=MAX_CHANGED_IDS
    )
    stateHash: Annotated[str, StringConstraints(min_length=1, max_length=128)]


class CinemaProvenance(BaseModel):
    model_config = _MODEL

    runId: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    programId: Annotated[str, StringConstraints(max_length=200)] | None = None
    packId: Annotated[str, StringConstraints(max_length=200)]
    template: TemplateKind
    label: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    validationOk: bool
    validationHash: Annotated[str, StringConstraints(max_length=128)] | None = None
    authoritative: Literal["svg"]


class CinemaForkMark(BaseModel):
    model_config = _MODEL

    seq: int = Field(ge=0)
    kind: Literal["data", "decision", "code"]
    summary: Annotated[str, StringConstraints(max_length=500)]


class CinemaDivergence(BaseModel):
    model_config = _MODEL

    seq: int = Field(ge=0)
    baselineSeq: int | None = Field(default=None, ge=0)


class CinemaScript(BaseModel):
    model_config = _MODEL

    schemaVersion: Literal["cinema/v1"]
    rendererVersion: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    layoutVersion: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    recipesHash: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    theme: Theme
    canvas: CinemaCanvas
    provenance: CinemaProvenance
    frames: list[CinemaFrame] = Field(default_factory=list, max_length=MAX_FRAMES)
    fork: CinemaForkMark | None = None
    divergence: CinemaDivergence | None = None

    @model_validator(mode="after")
    def _validate_timeline(self) -> "CinemaScript":
        previous_seq: int | None = None
        previous_start: int | None = None
        total_ms = 0
        for frame in self.frames:
            if previous_seq is not None and frame.seq <= previous_seq:
                raise ValueError("frame seq values must be strictly increasing")
            if previous_start is not None and frame.startMs < previous_start:
                raise ValueError("frame startMs values must be non-decreasing")
            previous_seq = frame.seq
            previous_start = frame.startMs
            total_ms += frame.durationMs
        if total_ms > MAX_TOTAL_DURATION_MS:
            raise ValueError("script duration exceeds 10 minutes")
        return self


class SegmentRequest(BaseModel):
    model_config = _MODEL

    key: SegmentKey
    script: CinemaScript

    @model_validator(mode="after")
    def _request_size(self) -> "SegmentRequest":
        payload = self.model_dump(mode="json", by_alias=True)
        size = len(canonical_json(payload).encode("utf-8"))
        if size > MAX_SCRIPT_BYTES:
            raise ValueError("segment request exceeds 8 MiB")
        return self


class ExportLane(BaseModel):
    model_config = _MODEL

    role: Literal["baseline", "challenger"] | None = None
    lane: Literal["baseline", "challenger"] | None = None
    runId: Annotated[str, StringConstraints(max_length=200)] | None = None
    title: Annotated[str, StringConstraints(max_length=200)] | None = None
    keys: list[SegmentKey] = Field(min_length=1, max_length=64)


class ExportChapter(BaseModel):
    model_config = _MODEL

    title: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    startMs: int = Field(ge=0, le=MAX_TOTAL_DURATION_MS)


class ExportRequest(BaseModel):
    model_config = _MODEL

    title: Annotated[str, StringConstraints(min_length=1, max_length=200)] = (
        "TraceViz Cinema"
    )
    lanes: list[ExportLane] = Field(default_factory=list, max_length=2)
    keys: list[SegmentKey] = Field(default_factory=list, max_length=64)
    chapters: list[ExportChapter] = Field(default_factory=list, max_length=100)
    divergence: CinemaDivergence | None = None
    # Client metadata from src/cinema/export.ts; presentation only.
    schemaVersion: str | None = None
    canvas: CinemaCanvas | None = None
    theme: Theme | None = None
    provenance: CinemaProvenance | None = None

    @model_validator(mode="after")
    def _at_least_one_lane(self) -> "ExportRequest":
        if not self.lanes and not self.keys:
            raise ValueError("export requires lanes or keys")
        if len(self.lanes) > 2:
            raise ValueError("at most two lanes are supported")
        return self

    def normalized_lanes(self) -> list[ExportLane]:
        if self.lanes:
            return [
                ExportLane(
                    role=lane.role or lane.lane or "baseline",
                    runId=lane.runId,
                    title=lane.title,
                    keys=list(lane.keys),
                )
                for lane in self.lanes
            ]
        return [ExportLane(role="baseline", keys=list(self.keys))]


class JobView(BaseModel):
    model_config = _MODEL

    id: str
    key: str | None = None
    status: Literal["queued", "rendering", "ready", "failed", "cancelled"]
    progress: float = Field(ge=0, le=1)
    error: str | None = None
    url: str | None = None


def script_payload(script: CinemaScript) -> dict[str, Any]:
    """JSON-safe script dict with aliases (``from`` for graph edges)."""
    return script.model_dump(mode="json", by_alias=True)


# Fields that affect the drawn video. Provenance, fork and divergence are
# metadata: the cache key deliberately excludes run id/parent so the same
# content can be reused across baseline and challenger lanes.
_RENDER_FIELDS = (
    "schemaVersion",
    "rendererVersion",
    "layoutVersion",
    "recipesHash",
    "theme",
    "canvas",
    "frames",
)


def script_hash(script: CinemaScript) -> str:
    from .canon import sha256_hex

    payload = script_payload(script)
    draw = {key: payload[key] for key in _RENDER_FIELDS}
    return sha256_hex(canonical_json(draw))
