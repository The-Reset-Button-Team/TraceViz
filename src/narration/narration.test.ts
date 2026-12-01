import { describe, expect, it } from "vitest";
import type { EventType, TraceEvent } from "../vta/types";
import { narrate, noteHasLiteralDigit } from "./index";

function makeEvent(
  type: EventType,
  payload: Record<string, unknown>,
  line?: number,
): TraceEvent {
  return {
    seq: 0,
    event_id: `event_${type}`,
    type,
    payload,
    ...(line === undefined ? {} : { source_ref: { line } }),
  };
}

type Sample = {
  event: TraceEvent;
  fragments: readonly string[];
};

/** Record<EventType, ...> makes the compiler check that every type is present. */
const SAMPLES: Record<EventType, Sample> = {
  compare: {
    event: makeEvent("compare", { i: 0, j: 1, left: 3, right: 5, result: -1 }),
    fragments: ["a[0]", "a[1]", "3", "5", "left value is smaller"],
  },
  swap: {
    event: makeEvent("swap", { i: 0, j: 1, before: [3, 5], after: [5, 3] }),
    fragments: ["a[0]", "a[1]", "[3, 5]", "[5, 3]"],
  },
  read: {
    event: makeEvent("read", { index: 2, value: 7 }),
    fragments: ["a[2]", "7"],
  },
  write: {
    event: makeEvent("write", { index: 2, old_value: 7, new_value: 9 }),
    fragments: ["a[2]", "7", "9"],
  },
  mark_sorted: {
    event: makeEvent("mark_sorted", { index: 2 }),
    fragments: ["a[2]", "sorted"],
  },
  set_range: {
    event: makeEvent("set_range", { low: 1, high: 7 }),
    fragments: ["1", "7", "positions"],
  },
  probe: {
    event: makeEvent("probe", { mid: 4, value: 8, target: 9, result: 0 }),
    fragments: ["position 4", "8", "9", "values are equal"],
  },
  found: {
    event: makeEvent("found", { index: 4 }),
    fragments: ["position 4", "target"],
  },
  not_found: {
    event: makeEvent("not_found", {}),
    fragments: ["target", "not in the search range"],
  },
  enqueue: {
    event: makeEvent("enqueue", { node: 3 }),
    fragments: ["node 3", "queue"],
  },
  dequeue: {
    event: makeEvent("dequeue", { node: 3 }),
    fragments: ["node 3", "front of the queue"],
  },
  visit: {
    event: makeEvent("visit", { node: 3 }),
    fragments: ["node 3"],
  },
  discover: {
    event: makeEvent("discover", { from: 1, to: 2 }),
    fragments: ["from 1 to 2"],
  },
  checkpoint: {
    event: makeEvent("checkpoint", { snapshot_id: "cp_1" }),
    fragments: ["checkpoint", "cp_1"],
  },
  call: {
    event: makeEvent("call", { fn: "mergeSort", args: [0, 4], depth: 1 }),
    fragments: ["mergeSort", "[0, 4]", "depth 1"],
  },
  return: {
    event: makeEvent("return", { fn: "mergeSort", value: null, depth: 1 }),
    fragments: ["mergeSort", "null", "depth 1"],
  },
  alloc: {
    event: makeEvent("alloc", { node: 1, value: 42 }),
    fragments: ["node 1", "42"],
  },
  set_next: {
    event: makeEvent("set_next", { node: 1, to: 2 }),
    fragments: ["node 1", "to 2"],
  },
  set_head: {
    event: makeEvent("set_head", { node: 2 }),
    fragments: ["head", "2"],
  },
  read_next: {
    event: makeEvent("read_next", { node: 1, to: null }),
    fragments: ["node 1", "null"],
  },
  read_value: {
    event: makeEvent("read_value", { node: 1, value: 42 }),
    fragments: ["node 1", "42"],
  },
  push: {
    event: makeEvent("push", { value: 42 }),
    fragments: ["42", "stack"],
  },
  pop: {
    event: makeEvent("pop", { value: 42 }),
    fragments: ["42", "stack"],
  },
};

const EVENT_TYPES: readonly EventType[] = [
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
];

describe("narrate templates", () => {
  it("covers every event type", () => {
    expect(Object.keys(SAMPLES).sort()).toEqual([...EVENT_TYPES].sort());
  });

  for (const type of EVENT_TYPES) {
    it(`narrates ${type} from its payload`, () => {
      const sample = SAMPLES[type];
      const sentence = narrate(sample.event);
      expect(sentence.length).toBeGreaterThan(0);
      expect(sentence).not.toContain("\n");
      expect(sentence.trim()).toBe(sentence);
      expect(sentence.endsWith(".")).toBe(true);
      for (const fragment of sample.fragments) {
        expect(sentence).toContain(fragment);
      }
    });
  }
});

describe("narrate line notes", () => {
  const comparePayload = { i: 0, j: 1, left: 3, right: 5, result: -1 };
  const compareEvent = makeEvent("compare", comparePayload, 3);
  const template = narrate(compareEvent);

  it("uses a valid note with payload placeholders", () => {
    const note = "Compare a[{i}]={left} with a[{j}]={right}: {result}.";
    expect(narrate(compareEvent, { 3: note })).toBe(
      "Compare a[0]=3 with a[1]=5: -1.",
    );
  });

  it("rejects a note containing a literal digit and uses the template", () => {
    const note = "Compare a[0] with a[1].";
    expect(narrate(compareEvent, { 3: note })).toBe(template);
  });

  it("rejects an unknown placeholder and uses the template", () => {
    const note = "Compare a[{missing}] with the next value.";
    expect(narrate(compareEvent, { 3: note })).toBe(template);
  });

  it("ignores notes for other lines", () => {
    const note = "Compare a[{i}] with a[{j}].";
    expect(narrate(compareEvent, { 4: note })).toBe(template);
  });

  it("ignores notes when the event has no source line", () => {
    const note = "Compare a[{i}] with a[{j}].";
    const noLine = makeEvent("compare", comparePayload);
    expect(narrate(noLine, { 3: note })).toBe(template);
  });

  it("rejects an empty note", () => {
    expect(narrate(compareEvent, { 3: "   " })).toBe(template);
  });

  it("collapses whitespace to one line and adds a full stop", () => {
    const note = "Compare   a[{i}]   with a[{j}]";
    expect(narrate(compareEvent, { 3: note })).toBe(
      "Compare a[0] with a[1].",
    );
  });

  it("keeps sentence punctuation that is already present", () => {
    const note = "Compare a[{i}] with a[{j}]?";
    expect(narrate(compareEvent, { 3: note })).toBe(
      "Compare a[0] with a[1]?",
    );
  });

  it("treats digits inside a placeholder name as placeholder text", () => {
    expect(noteHasLiteralDigit("a[{i}]")).toBe(false);
    expect(noteHasLiteralDigit("a[{i1}]")).toBe(false);
    expect(noteHasLiteralDigit("a[1]")).toBe(true);
  });
});

describe("narrate edge cases", () => {
  it("formats nested payload values without dropping data", () => {
    const event = makeEvent("swap", {
      i: 0,
      j: 1,
      before: [1, 2],
      after: [2, 1],
    });
    expect(narrate(event)).toContain("[1, 2] becomes [2, 1]");
  });

  it("renders null node links plainly", () => {
    const event = makeEvent("set_next", { node: 7, to: null });
    expect(narrate(event)).toBe("Point node 7 to null.");
  });

  it("renders string payload values without quotes", () => {
    const event = makeEvent("visit", { node: "n_3" });
    expect(narrate(event)).toBe("Visit node n_3.");
  });
});
