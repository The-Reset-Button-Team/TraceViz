/**
 * One fixed template per VTA event type (docs/vta-spec.md section 11).
 * Templates contain no literal digits: numbers are bound from the payload.
 */

import type { EventType, TraceEvent } from "../vta/types";
import { firstPresent, formatValue } from "./format";

type Template = (event: TraceEvent) => string;

function value(event: TraceEvent, key: string): string {
  return formatValue(event.payload[key]);
}

function nodeValue(event: TraceEvent, keys: readonly string[]): string {
  return formatValue(firstPresent(event.payload, keys));
}

/** compare/probe share the -1 | 0 | 1 result convention from the contract. */
function comparisonOutcome(event: TraceEvent): string {
  const result = event.payload["result"];
  if (result === -1) return "the left value is smaller";
  if (result === 0) return "the values are equal";
  if (result === 1) return "the left value is larger";
  return `the comparison result is ${formatValue(result)}`;
}

export const TEMPLATES: Record<EventType, Template> = {
  compare: (event) =>
    `Compare a[${value(event, "i")}]=${value(event, "left")} with a[${value(
      event,
      "j",
    )}]=${value(event, "right")}: ${comparisonOutcome(event)}.`,

  swap: (event) =>
    `Swap a[${value(event, "i")}] with a[${value(event, "j")}]: ${value(
      event,
      "before",
    )} becomes ${value(event, "after")}.`,

  read: (event) => `Read a[${value(event, "index")}] = ${value(event, "value")}.`,

  write: (event) =>
    `Write a[${value(event, "index")}]: ${value(event, "old_value")} becomes ${value(
      event,
      "new_value",
    )}.`,

  mark_sorted: (event) => `Mark a[${value(event, "index")}] as sorted.`,

  set_range: (event) =>
    `Restrict the search to positions ${value(event, "low")} through ${value(
      event,
      "high",
    )}.`,

  probe: (event) =>
    `Probe position ${value(event, "mid")} with value ${value(
      event,
      "value",
    )} against target ${value(event, "target")}: ${comparisonOutcome(event)}.`,

  found: (event) => `Found the target at position ${value(event, "index")}.`,

  not_found: () => "The target is not in the search range.",

  // BFS uses `node`; the stack/queue pack reuses enqueue/dequeue with `value`.
  enqueue: (event) =>
    `Add node ${nodeValue(event, ["node", "value", "item"])} to the queue.`,
  dequeue: (event) =>
    `Take node ${nodeValue(event, ["node", "value", "item"])} from the front of the queue.`,
  visit: (event) => `Visit node ${nodeValue(event, ["node", "value"])}.`,
  discover: (event) =>
    `Examine the edge from ${value(event, "from")} to ${value(event, "to")}.`,

  checkpoint: (event) => `Save checkpoint ${value(event, "snapshot_id")}.`,

  call: (event) =>
    `Call ${value(event, "fn")} with arguments ${value(
      event,
      "args",
    )} at depth ${value(event, "depth")}.`,
  return: (event) =>
    `Return from ${value(event, "fn")} with value ${value(
      event,
      "value",
    )} at depth ${value(event, "depth")}.`,

  alloc: (event) =>
    `Allocate node ${value(event, "node")} with value ${value(event, "value")}.`,
  set_next: (event) =>
    `Point node ${value(event, "node")} to ${value(event, "to")}.`,
  set_head: (event) => `Set the head to ${value(event, "node")}.`,
  read_next: (event) =>
    `Read the next pointer of node ${value(event, "node")}: ${value(event, "to")}.`,
  read_value: (event) =>
    `Read the value of node ${value(event, "node")}: ${value(event, "value")}.`,

  push: (event) => `Push ${nodeValue(event, ["value", "item"])} onto the stack.`,
  pop: (event) => `Pop ${nodeValue(event, ["value", "item"])} from the stack.`,
};

/** Template sentence for an event, ignoring line notes. */
export function narrateTemplate(event: TraceEvent): string {
  const template: Template | undefined = TEMPLATES[event.type];
  if (template === undefined) {
    return `An event of type ${event.type} occurred.`;
  }
  return template(event);
}
