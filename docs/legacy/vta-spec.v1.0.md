# Visualization Trace Algebra (VTA) Specification — v1.0

> **Status:** Draft v1.0 (MVP)  
> **Scope:** Independent trace contract (`packages/vta/`). Free of FastAPI, LLM, and rendering library dependencies.

## 1. Design Principles

1. **Versioned Contract:** Every trace and operation schema declares `vta_version` (`"1.0"`).
2. **Stable Identifiers:** Traces use a unique `trace_id`; events use contiguous 0-based `seq` integers and stable `event_id` strings (`ev_0000`, `ev_0001`, ...).
3. **Separation of Concerns:** VTA records *semantic execution state* only. Presentation metadata (colors, coordinates, durations, themes) belongs in RSL, never in VTA.
4. **Ordered & Replayable:** Execution is modeled as $S_0 \to S_1 \to \dots \to S_n$ where $S_{k+1} = T(S_k, O_k)$. Replaying all events from `initial_state` must deterministically reproduce `final_state`.
5. **Explicit Operations & Typed Payloads:** Every event has an explicit `type` from the registered catalogue and a strictly typed `payload`. Unknown operations are rejected.
6. **Checkpoints:** Large traces may emit `checkpoint` events storing state snapshots while preserving full event ordering.
7. **No Executable Code:** VTA traces must never contain Python, JavaScript, or arbitrary executable snippets.

---

## 2. Top-Level Trace Contract

| Field | Type | Required | Description |
|---|---|---|---|
| `vta_version` | `string` (`"1.0"`) | Yes | VTA schema version. |
| `trace_id` | `string` (minLength 1) | Yes | Unique trace identifier (e.g., `tr_01J...`). |
| `domain` | `string` | Yes | Concept domain (e.g., `"dsa"`, `"os"`, `"dbms"`). |
| `algorithm` | `string` | Yes | Allowlisted algorithm ID (e.g., `"bubble_sort"`). |
| `simulator_version` | `string` | Yes | SemVer of the deterministic simulator. |
| `input` | `object` | Yes | Canonicalized input parameters. |
| `initial_state` | `object` | Yes | Initial state $S_0$ before any events. |
| `events` | `array<VTAEvent>` | Yes | Ordered sequence of semantic execution events. |
| `final_state` | `object` | Yes | Final state $S_n$ after all events. |
| `summary` | `TraceSummary` | Yes | `{ "event_count": int, "status": "completed" \| "failed" \| "aborted" }`. |
| `metadata` | `object` | No | Optional non-semantic provenance (timestamps, limits). |

---

## 3. Event Envelope

Each item in `events` has:

| Field | Type | Required | Description |
|---|---|---|---|
| `seq` | `integer` ($\ge 0$) | Yes | Contiguous 0-based sequence index (`0, 1, 2, ...`). |
| `event_id` | `string` | Yes | Stable identifier (e.g., `"ev_0000"`). |
| `type` | `string` | Yes | Registered operation name from the event catalogue. |
| `payload` | `object` | Yes | Operation-specific typed payload. |
| `source_ref` | `object` | No | Optional source mapping (`{"line": int, "column"?: int, "file"?: str}`). |

---

## 4. MVP Event Catalogue (`v1.0`)

| Event `type` | Required `payload` fields | Optional `payload` fields | State Transition Semantics |
|---|---|---|---|
| `compare` | `i` (int $\ge 0$), `j` (int $\ge 0$), `left` (any), `right` (any) | — | Asserts `array[i] == left` and `array[j] == right`. State unchanged. |
| `swap` | `i` (int $\ge 0$), `j` (int $\ge 0$), `before` (array[2]), `after` (array[2]) | — | Asserts `[array[i], array[j]] == before`, exchanges `array[i]` and `array[j]`, asserts result equals `after`. |
| `write` | `index` (int $\ge 0$), `old_value` (any), `new_value` (any) | — | Asserts `array[index] == old_value`, sets `array[index] = new_value`. |
| `visit_node` | `node_id` (string) | — | Records `node_id` in `state["visited"]`. |
| `add_edge` | `edge_id` (string), `source` (string), `target` (string) | — | Appends `{"edge_id", "source", "target"}` to `state["edges"]`. |
| `enqueue` | `queue_id` (string), `value` (any) | — | Appends `value` to `state["queues"][queue_id]`. |
| `dequeue` | `queue_id` (string), `value` (any) | — | Pops front of `state["queues"][queue_id]` and asserts it equals `value`. |
| `push` | `stack_id` (string), `value` (any) | — | Appends `value` to `state["stacks"][stack_id]`. |
| `pop` | `stack_id` (string), `value` (any) | — | Pops top of `state["stacks"][stack_id]` and asserts it equals `value`. |
| `checkpoint` | `snapshot_id` (string) | `state` (object) | Records a checkpoint; if `state` is present, validates against current replayed state. |
