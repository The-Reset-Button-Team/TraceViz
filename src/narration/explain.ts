/**
 * A short "why this step matters" line. This is presentation copy, derived
 * only from the event type and the pack template; it never supplies state or
 * correctness. The exact values stay in `narrate`.
 */

import type { TraceEvent } from "../vta/types";

const EVENT_WHY: Readonly<Partial<Record<TraceEvent["type"], string>>> = {
  compare: "The comparison result decides which value moves or which branch is taken.",
  swap: "The two values exchange positions, so the order of the data changes.",
  read: "The algorithm examines a stored value without changing it.",
  write: "A stored value changes; every later step sees the new value.",
  mark_sorted: "This position is now final and will not move again.",
  set_range: "The search window shrinks, so the next probe comes from a smaller range.",
  probe: "The probe compares the middle value with the target and narrows the search.",
  found: "The search succeeded; the result is the index reported here.",
  not_found: "The search exhausted its evidence; the target is absent from the range.",
  enqueue: "The item joins the back of the queue and will be handled later.",
  dequeue: "The item leaves the front of the queue; the queue order is preserved.",
  visit: "The algorithm marks this item as processed.",
  discover: "An edge is examined; this is the evidence for reachability.",
  checkpoint: "The run saves a semantic boundary; it does not change the algorithm state.",
  call: "A recursive call opens a new frame and a new local world.",
  return: "A frame closes and hands its result back to the caller.",
  alloc: "A new node enters the structure and receives a stable identity.",
  set_next: "A pointer is reassigned; the arrow in the diagram follows the node id.",
  set_head: "The entry point of the list changes; reachability may change with it.",
  read_next: "The algorithm follows the next pointer without changing it.",
  read_value: "The algorithm reads a node value without changing the node.",
  push: "The item is placed on top of the stack; the newest item leaves first.",
  pop: "The newest item leaves the stack; LIFO order is preserved.",
};

const TEMPLATE_WHY: Readonly<Record<string, string>> = {
  Scheduler: "The scheduler is moving the CPU between processes; the Gantt chart and ready queue show the consequence.",
  Paging: "The memory manager is resolving a page access against the physical frames; a miss needs an eviction and a load.",
  BTree: "The index is following separators toward a leaf; the tree remains ordered and balanced.",
  Transactions: "Two transactions are interleaving; locks and the conflict graph decide whether the result is serializable.",
};

export function whyFor(
  event: TraceEvent | undefined,
  template: string | undefined,
): string {
  if (event === undefined) {
    return "The run starts from the input; no operation has happened yet.";
  }
  const snapshot = String(event.payload["snapshot_id"] ?? "");
  if (event.type === "checkpoint" && snapshot.startsWith("begin:")) {
    return "A transaction starts; the following reads and writes belong to it until it commits.";
  }
  if (event.type === "checkpoint" && snapshot.startsWith("focus:")) {
    return "Control switches to another transaction; the next operations are attributed to that actor.";
  }
  if (template === "Transactions" && event.type === "visit") {
    return "The transaction commits; its locks are released and its writes become visible to later work.";
  }
  if (template === "Transactions" && event.type === "enqueue") {
    return "A lock is acquired; another transaction must wait for this variable.";
  }
  if (template === "Transactions" && event.type === "dequeue") {
    return "A lock is released; the next transaction can work on this variable.";
  }
  const structural =
    template === undefined ? undefined : TEMPLATE_WHY[template];
  const eventWhy = EVENT_WHY[event.type];
  if (structural !== undefined && eventWhy !== undefined) {
    return `${structural} ${eventWhy}`;
  }
  return eventWhy ?? structural ?? "This step changes the replay state.";
}
