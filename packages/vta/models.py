"""Pydantic v2 models for Visualization Trace Algebra (VTA) v1.0."""

from __future__ import annotations

from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, ConfigDict, Field


class _StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SourceRef(_StrictModel):
    """Optional source-code location associated with a trace event."""

    line: int = Field(ge=1)
    column: int | None = Field(default=None, ge=1)
    file: str | None = Field(default=None, min_length=1)


# ---------------------------------------------------------------------------
# Operation-specific payloads
# ---------------------------------------------------------------------------


class ComparePayload(_StrictModel):
    i: int = Field(ge=0)
    j: int = Field(ge=0)
    left: Any
    right: Any


class SwapPayload(_StrictModel):
    i: int = Field(ge=0)
    j: int = Field(ge=0)
    before: tuple[Any, Any]
    after: tuple[Any, Any]


class WritePayload(_StrictModel):
    index: int = Field(ge=0)
    old_value: Any
    new_value: Any


class VisitNodePayload(_StrictModel):
    node_id: str = Field(min_length=1)


class AddEdgePayload(_StrictModel):
    edge_id: str = Field(min_length=1)
    source: str = Field(min_length=1)
    target: str = Field(min_length=1)


class QueueOpPayload(_StrictModel):
    queue_id: str = Field(min_length=1)
    value: Any


class StackOpPayload(_StrictModel):
    stack_id: str = Field(min_length=1)
    value: Any


class CheckpointPayload(_StrictModel):
    snapshot_id: str = Field(min_length=1)
    state: dict[str, Any] | None = None


# ---------------------------------------------------------------------------
# Discriminated event union
# ---------------------------------------------------------------------------


class _BaseEvent(_StrictModel):
    seq: int = Field(ge=0)
    event_id: str = Field(min_length=1)
    source_ref: SourceRef | None = None


class CompareEvent(_BaseEvent):
    type: Literal["compare"] = "compare"
    payload: ComparePayload


class SwapEvent(_BaseEvent):
    type: Literal["swap"] = "swap"
    payload: SwapPayload


class WriteEvent(_BaseEvent):
    type: Literal["write"] = "write"
    payload: WritePayload


class VisitNodeEvent(_BaseEvent):
    type: Literal["visit_node"] = "visit_node"
    payload: VisitNodePayload


class AddEdgeEvent(_BaseEvent):
    type: Literal["add_edge"] = "add_edge"
    payload: AddEdgePayload


class EnqueueEvent(_BaseEvent):
    type: Literal["enqueue"] = "enqueue"
    payload: QueueOpPayload


class DequeueEvent(_BaseEvent):
    type: Literal["dequeue"] = "dequeue"
    payload: QueueOpPayload


class PushEvent(_BaseEvent):
    type: Literal["push"] = "push"
    payload: StackOpPayload


class PopEvent(_BaseEvent):
    type: Literal["pop"] = "pop"
    payload: StackOpPayload


class CheckpointEvent(_BaseEvent):
    type: Literal["checkpoint"] = "checkpoint"
    payload: CheckpointPayload


VTAEvent = Annotated[
    Union[
        CompareEvent,
        SwapEvent,
        WriteEvent,
        VisitNodeEvent,
        AddEdgeEvent,
        EnqueueEvent,
        DequeueEvent,
        PushEvent,
        PopEvent,
        CheckpointEvent,
    ],
    Field(discriminator="type"),
]


# ---------------------------------------------------------------------------
# Top-level trace contract
# ---------------------------------------------------------------------------


class TraceSummary(_StrictModel):
    event_count: int = Field(ge=0)
    status: Literal["completed", "failed", "aborted"]


class VTATrace(_StrictModel):
    """Top-level VTA v1.0 execution trace."""

    vta_version: Literal["1.0"] = "1.0"
    trace_id: str = Field(min_length=1)
    domain: str = Field(min_length=1)
    algorithm: str = Field(min_length=1)
    simulator_version: str = Field(min_length=1)
    input: dict[str, Any]
    initial_state: dict[str, Any]
    events: list[VTAEvent]
    final_state: dict[str, Any]
    summary: TraceSummary
    metadata: dict[str, Any] | None = None
