/**
 * Linked-list oracle. Plain code, independent of `src/lang`.
 *
 * It rebuilds the intended list on a plain array model, replays alloc /
 * set_next / set_head events onto its own node map, then checks:
 *   - traversal from the head equals the model;
 *   - there is no cycle;
 *   - no intended node was lost and no extra node is reachable;
 *   - for delete, the removed node is unreachable;
 *   - for find-middle, the returned value is the lower middle.
 */

import type { OracleResult, Run, State, TraceEvent } from "../../vta/types";
import {
  asNodeRef,
  asNumber,
  asRecord,
  fail,
  failAt,
  messageOf,
  ok,
  sameNumbers,
  sameStrings,
} from "../util";
import { linkedListInput, type LinkedListInput } from "./input";

type Operation = "reverse" | "insert" | "delete" | "find_middle";

type ModelNode = { value: number; next: string | null };
type Model = { nodes: Map<string, ModelNode>; head: string | null };

type Traversal =
  | { ok: true; ids: string[]; values: number[] }
  | { ok: false; reason: "cycle" | "missing"; node: string };

const OPERATION_BY_PROGRAM: Readonly<Record<string, Operation>> = {
  linked_list_reverse: "reverse",
  linked_list_insert: "insert",
  linked_list_delete: "delete",
  linked_list_find_middle: "find_middle",
};

function cloneModel(model: Model): Model {
  const nodes = new Map<string, ModelNode>();
  for (const [id, node] of model.nodes) {
    nodes.set(id, { value: node.value, next: node.next });
  }
  return { nodes, head: model.head };
}

function modelFromState(state: State): Model {
  const rawNodes = asRecord(state.nodes, "state.nodes");
  const nodes = new Map<string, ModelNode>();
  for (const [id, raw] of Object.entries(rawNodes)) {
    const node = asRecord(raw, `state.nodes.${id}`);
    nodes.set(id, {
      value: asNumber(node.value, `state.nodes.${id}.value`),
      next: asNodeRef(node.next, `state.nodes.${id}.next`),
    });
  }
  return { nodes, head: asNodeRef(state.head, "state.head") };
}

function traverse(model: Model): Traversal {
  const ids: string[] = [];
  const values: number[] = [];
  const seen = new Set<string>();
  let current = model.head;
  while (current !== null) {
    if (seen.has(current)) {
      return { ok: false, reason: "cycle", node: current };
    }
    seen.add(current);
    const node = model.nodes.get(current);
    if (node === undefined) {
      return { ok: false, reason: "missing", node: current };
    }
    ids.push(current);
    values.push(node.value);
    current = node.next;
  }
  return { ok: true, ids, values };
}

type Replay =
  | { ok: true; model: Model; allocations: string[] }
  | { ok: false; result: OracleResult };

function replay(
  initial: Model,
  events: readonly TraceEvent[],
): Replay {
  const model = cloneModel(initial);
  const allocations: string[] = [];
  for (const event of events) {
    switch (event.type) {
      case "alloc": {
        const node = asNodeRef(event.payload.node, "payload.node");
        if (node === null) {
          return {
            ok: false,
            result: failAt(
              "alloc_missing_node",
              "alloc did not name a node",
              event.seq,
            ),
          };
        }
        if (model.nodes.has(node)) {
          return {
            ok: false,
            result: failAt(
              "alloc_duplicate",
              "alloc reused an existing node id",
              event.seq,
              node,
              node,
            ),
          };
        }
        const value = asNumber(event.payload.value, "payload.value");
        model.nodes.set(node, { value, next: null });
        allocations.push(node);
        break;
      }
      case "set_next": {
        const node = asNodeRef(event.payload.node, "payload.node");
        if (node === null) {
          return {
            ok: false,
            result: failAt(
              "set_next_missing_node",
              "set_next did not name a node",
              event.seq,
            ),
          };
        }
        const entry = model.nodes.get(node);
        if (entry === undefined) {
          return {
            ok: false,
            result: failAt(
              "set_next_unknown_node",
              "set_next referenced an unknown node",
              event.seq,
              [...model.nodes.keys()],
              node,
            ),
          };
        }
        entry.next = asNodeRef(event.payload.to, "payload.to");
        break;
      }
      case "set_head": {
        const node = asNodeRef(event.payload.node, "payload.node");
        if (node !== null && !model.nodes.has(node)) {
          return {
            ok: false,
            result: failAt(
              "set_head_unknown_node",
              "set_head referenced an unknown node",
              event.seq,
              [...model.nodes.keys()],
              node,
            ),
          };
        }
        model.head = node;
        break;
      }
      case "read_next": {
        const node = asNodeRef(event.payload.node, "payload.node");
        if (node === null) {
          return {
            ok: false,
            result: failAt(
              "read_next_missing_node",
              "read_next did not name a node",
              event.seq,
            ),
          };
        }
        const entry = model.nodes.get(node);
        if (entry === undefined) {
          return {
            ok: false,
            result: failAt(
              "read_next_unknown_node",
              "read_next referenced an unknown node",
              event.seq,
              [...model.nodes.keys()],
              node,
            ),
          };
        }
        const to = asNodeRef(event.payload.to, "payload.to");
        if (entry.next !== to) {
          return {
            ok: false,
            result: failAt(
              "read_next_pre_state",
              "read_next does not match the replayed links",
              event.seq,
              entry.next,
              to,
            ),
          };
        }
        break;
      }
      case "read_value": {
        const node = asNodeRef(event.payload.node, "payload.node");
        if (node === null) {
          return {
            ok: false,
            result: failAt(
              "read_value_missing_node",
              "read_value did not name a node",
              event.seq,
            ),
          };
        }
        const entry = model.nodes.get(node);
        if (entry === undefined) {
          return {
            ok: false,
            result: failAt(
              "read_value_unknown_node",
              "read_value referenced an unknown node",
              event.seq,
              [...model.nodes.keys()],
              node,
            ),
          };
        }
        const value = asNumber(event.payload.value, "payload.value");
        if (entry.value !== value) {
          return {
            ok: false,
            result: failAt(
              "read_value_pre_state",
              "read_value does not match the replayed node",
              event.seq,
              entry.value,
              value,
            ),
          };
        }
        break;
      }
      default:
        break;
    }
  }
  return { ok: true, model, allocations };
}

function modelArray(model: Model): number[] {
  const traversal = traverse(model);
  return traversal.ok ? traversal.values : [];
}

function expectedValues(
  operation: Operation,
  input: LinkedListInput,
): { ok: true; values: number[] } | { ok: false; result: OracleResult } {
  const values = [...input.values];
  switch (operation) {
    case "reverse":
      return { ok: true, values: values.reverse() };
    case "find_middle":
      return { ok: true, values };
    case "insert": {
      if (input.index === undefined || input.value === undefined) {
        return {
          ok: false,
          result: fail(
            "missing_input",
            "insert needs both an index and a value",
          ),
        };
      }
      values.splice(input.index, 0, input.value);
      return { ok: true, values };
    }
    case "delete": {
      if (input.index === undefined) {
        return {
          ok: false,
          result: fail("missing_input", "delete needs an index"),
        };
      }
      if (input.index < values.length) {
        values.splice(input.index, 1);
      }
      return { ok: true, values };
    }
  }
}

function expectedIds(
  operation: Operation,
  input: LinkedListInput,
  initialIds: readonly string[],
  allocations: readonly string[],
): { ok: true; ids: string[] } | { ok: false; result: OracleResult } {
  const ids = [...initialIds];
  switch (operation) {
    case "reverse":
      ids.reverse();
      break;
    case "find_middle":
      break;
    case "insert": {
      if (input.index === undefined) {
        return {
          ok: false,
          result: fail("missing_input", "insert needs an index"),
        };
      }
      const inserted = allocations[0];
      if (inserted === undefined || allocations.length !== 1) {
        return {
          ok: false,
          result: fail(
            "insert_allocation",
            "insert must allocate exactly one new node",
          ),
        };
      }
      ids.splice(input.index, 0, inserted);
      break;
    }
    case "delete":
      if (input.index !== undefined && input.index < ids.length) {
        ids.splice(input.index, 1);
      }
      break;
  }
  return { ok: true, ids };
}

function lastReturnValue(events: readonly TraceEvent[]): unknown {
  let value: unknown;
  for (const event of events) {
    if (event.type === "return") {
      value = event.payload.value;
    }
  }
  return value;
}

function sameModel(left: Model, right: Model): boolean {
  if (left.head !== right.head || left.nodes.size !== right.nodes.size) {
    return false;
  }
  for (const [id, node] of left.nodes) {
    const other = right.nodes.get(id);
    if (
      other === undefined ||
      other.value !== node.value ||
      other.next !== node.next
    ) {
      return false;
    }
  }
  return true;
}

export function linkedListOracle(input: unknown, run: Run): OracleResult {
  try {
    const parsed = linkedListInput(asRecord(input, "linked_list input"));
    const operation = OPERATION_BY_PROGRAM[run.algo];
    if (operation === undefined) {
      return fail(
        "unknown_program",
        `the linked-list oracle does not know program ${run.algo}`,
      );
    }

    const initial = modelFromState(run.initial_state);
    const initialTraversal = traverse(initial);
    if (!initialTraversal.ok) {
      return fail(
        "initial_model_invalid",
        `the initial list has a ${initialTraversal.reason} at ${initialTraversal.node}`,
      );
    }
    if (
      !sameNumbers(initialTraversal.values, parsed.values) ||
      initialTraversal.ids.length !== parsed.values.length
    ) {
      return fail(
        "initial_state_mismatch",
        "the initial list does not match the input values",
      );
    }

    const replayResult = replay(initial, run.events);
    if (!replayResult.ok) {
      return replayResult.result;
    }
    const final = replayResult.model;
    const finalTraversal = traverse(final);
    if (!finalTraversal.ok) {
      return fail(
        "cycle_or_missing_node",
        finalTraversal.reason === "cycle"
          ? `the list has a cycle at ${finalTraversal.node}`
          : `the list points at a missing node ${finalTraversal.node}`,
      );
    }

    const wantedValues = expectedValues(operation, parsed);
    if (!wantedValues.ok) {
      return wantedValues.result;
    }
    if (!sameNumbers(finalTraversal.values, wantedValues.values)) {
      return {
        ok: false,
        code: "traversal_mismatch",
        message: "list traversal does not match the intended operation",
        expected: wantedValues.values,
        actual: finalTraversal.values,
      };
    }

    const wantedIds = expectedIds(
      operation,
      parsed,
      initialTraversal.ids,
      replayResult.allocations,
    );
    if (!wantedIds.ok) {
      return wantedIds.result;
    }
    if (!sameStrings(finalTraversal.ids, wantedIds.ids)) {
      return {
        ok: false,
        code: "node_model_mismatch",
        message: "reachable nodes do not match the intended node model",
        expected: wantedIds.ids,
        actual: finalTraversal.ids,
      };
    }

    for (const allocated of replayResult.allocations) {
      if (!wantedIds.ids.includes(allocated)) {
        return {
          ok: false,
          code: "lost_node",
          message: `allocated node ${allocated} is not reachable`,
          expected: wantedIds.ids,
          actual: finalTraversal.ids,
        };
      }
    }

    if (operation === "delete" && parsed.index !== undefined) {
      const deleted = initialTraversal.ids[parsed.index];
      if (deleted !== undefined && finalTraversal.ids.includes(deleted)) {
        return {
          ok: false,
          code: "deleted_node_reachable",
          message: `deleted node ${deleted} is still reachable`,
          expected: wantedIds.ids,
          actual: finalTraversal.ids,
        };
      }
    }

    if (operation === "find_middle") {
      const middle =
        parsed.values.length > 0
          ? parsed.values[Math.floor((parsed.values.length - 1) / 2)]
          : null;
      const returned = lastReturnValue(run.events);
      if (middle === null) {
        if (returned !== null) {
          return {
            ok: false,
            code: "middle_result",
            message: "an empty list has no middle value",
            expected: null,
            actual: returned,
          };
        }
      } else if (returned !== middle) {
        return {
          ok: false,
          code: "middle_result",
          message: "find-middle returned the wrong value",
          expected: middle,
          actual: returned,
        };
      }
    }

    const finalStateModel = modelFromState(run.final_state);
    if (!sameModel(final, finalStateModel)) {
      return fail(
        "state_divergence",
        "final state does not match the replayed list events",
      );
    }

    // The array model is the independent reference for the intended result.
    if (!sameNumbers(modelArray(final), wantedValues.values)) {
      return fail(
        "model_mismatch",
        "the replayed list does not match the plain array model",
      );
    }

    return ok();
  } catch (error) {
    return fail("oracle_error", messageOf(error));
  }
}

export { expectedValues as linkedListExpectedValues };
