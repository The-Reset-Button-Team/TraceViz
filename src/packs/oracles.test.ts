import { describe, expect, it } from "vitest";
import type {
  EventType,
  Input,
  Run,
  TraceEvent,
} from "../vta/types";
import type { Pack } from "./types";
import { getPack } from "./registry";

type DraftEvent = {
  type: EventType;
  payload: Record<string, unknown>;
};

function runFor(
  pack: Pack,
  algo: string,
  input: unknown,
  drafts: readonly DraftEvent[],
  applyReducers = true,
): Run {
  const parsed = pack.inputSchema.parse(input);
  const initial = pack.initState(parsed);
  let state = initial;
  const events: TraceEvent[] = drafts.map((draft, seq) => ({
    seq,
    event_id: `e${String(seq)}`,
    type: draft.type,
    payload: draft.payload,
  }));
  if (applyReducers) {
    for (const event of events) {
      const reducer = pack.reducers[event.type];
      if (reducer !== undefined) {
        state = reducer(state, event);
      }
    }
  }
  return {
    id: "run",
    algo,
    program: "",
    input: parsed,
    overrides: [],
    events,
    initial_state: initial,
    final_state: state,
    status: "completed",
    summary: { event_count: events.length, steps: events.length },
  };
}

function packOrThrow(id: string): Pack {
  const pack = getPack(id);
  if (pack === undefined) {
    throw new Error(`missing pack ${id}`);
  }
  return pack;
}

function oracle(
  packId: string,
  algo: string,
  input: Input,
  events: DraftEvent[],
  applyReducers = true,
) {
  const pack = packOrThrow(packId);
  return pack.oracle(input, runFor(pack, algo, input, events, applyReducers));
}

describe("arrays oracle", () => {
  const events: DraftEvent[] = [
    { type: "compare", payload: { i: 0, j: 1, left: 3, right: 1, result: 1 } },
    {
      type: "swap",
      payload: { i: 0, j: 1, before: [3, 1], after: [1, 3] },
    },
    { type: "compare", payload: { i: 1, j: 2, left: 3, right: 2, result: 1 } },
    {
      type: "swap",
      payload: { i: 1, j: 2, before: [3, 2], after: [2, 3] },
    },
    { type: "compare", payload: { i: 0, j: 1, left: 1, right: 2, result: -1 } },
  ];

  it("accepts a correct bubble-sort run", () => {
    const result = oracle("arrays", "bubble_sort", { array: [3, 1, 2] }, events);
    expect(result).toEqual({ ok: true });
  });

  it("rejects a swap whose before-state is wrong", () => {
    const result = oracle(
      "arrays",
      "bubble_sort",
      { array: [3, 1, 2] },
      [
        {
          type: "swap",
          payload: { i: 0, j: 1, before: [3, 2], after: [2, 3] },
        },
      ],
      false,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("swap_pre_state");
    }
  });

  it("throws from reducers on mismatched pre-state", () => {
    const pack = packOrThrow("arrays");
    const state = pack.initState(pack.inputSchema.parse({ arr: [3, 1, 2] }));
    const compare = pack.reducers.compare;
    const swap = pack.reducers.swap;
    const write = pack.reducers.write;
    expect(compare).toBeDefined();
    expect(swap).toBeDefined();
    expect(write).toBeDefined();
    if (compare !== undefined) {
      expect(() =>
        compare(state, {
          seq: 0,
          event_id: "e0",
          type: "compare",
          payload: { i: 0, j: 1, left: 3, right: 2, result: 1 },
        }),
      ).toThrow(/pre-state mismatch/);
    }
    if (swap !== undefined) {
      expect(() =>
        swap(state, {
          seq: 0,
          event_id: "e0",
          type: "swap",
          payload: { i: 0, j: 1, before: [3, 2], after: [2, 3] },
        }),
      ).toThrow(/pre-state mismatch/);
    }
    if (write !== undefined) {
      expect(() =>
        write(state, {
          seq: 0,
          event_id: "e0",
          type: "write",
          payload: { index: 0, old_value: 2, new_value: 9 },
        }),
      ).toThrow(/pre-state mismatch/);
    }
  });

  it("accepts a correct binary search run", () => {
    const result = oracle(
      "arrays",
      "binary_search",
      { array: [1, 3, 5, 7], target: 5 },
      [
        { type: "set_range", payload: { low: 0, high: 3 } },
        { type: "probe", payload: { mid: 1, value: 3, target: 5, result: -1 } },
        { type: "set_range", payload: { low: 2, high: 3 } },
        { type: "probe", payload: { mid: 2, value: 5, target: 5, result: 0 } },
        { type: "found", payload: { index: 2 } },
      ],
    );
    expect(result).toEqual({ ok: true });
  });

  it("rejects a search that reports the wrong index", () => {
    const result = oracle(
      "arrays",
      "binary_search",
      { array: [1, 3, 5, 7], target: 5 },
      [{ type: "found", payload: { index: 1 } }],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("search_wrong_index");
    }
  });
});

describe("linked-list oracle", () => {
  const input = { values: [1, 2, 3], index: 1, value: 9 };

  it("accepts a correct reversal and rejects a cycle", () => {
    const correct: DraftEvent[] = [
      { type: "set_head", payload: { node: "n0" } },
      { type: "read_next", payload: { node: "n0", to: "n1" } },
      { type: "set_next", payload: { node: "n0", to: null } },
      { type: "read_next", payload: { node: "n1", to: "n2" } },
      { type: "set_next", payload: { node: "n1", to: "n0" } },
      { type: "read_next", payload: { node: "n2", to: null } },
      { type: "set_next", payload: { node: "n2", to: "n1" } },
      { type: "set_head", payload: { node: "n2" } },
    ];
    expect(oracle("linked_list", "linked_list_reverse", input, correct)).toEqual({
      ok: true,
    });

    const cyclic = correct.filter(
      (event) =>
        !(event.type === "set_next" && event.payload.node === "n0"),
    );
    const result = oracle("linked_list", "linked_list_reverse", input, cyclic);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("cycle_or_missing_node");
    }
  });

  it("accepts insertion and flags a lost allocated node", () => {
    const correct: DraftEvent[] = [
      { type: "alloc", payload: { node: "n3", value: 9 } },
      { type: "set_next", payload: { node: "n3", to: "n1" } },
      { type: "set_next", payload: { node: "n0", to: "n3" } },
    ];
    expect(oracle("linked_list", "linked_list_insert", input, correct)).toEqual({
      ok: true,
    });

    const lost: DraftEvent[] = [
      { type: "alloc", payload: { node: "n3", value: 9 } },
    ];
    const result = oracle("linked_list", "linked_list_insert", input, lost);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("traversal_mismatch");
    }
  });

  it("accepts deletion and requires the removed node to leave the list", () => {
    const correct: DraftEvent[] = [
      { type: "set_next", payload: { node: "n0", to: "n2" } },
    ];
    expect(oracle("linked_list", "linked_list_delete", input, correct)).toEqual({
      ok: true,
    });

    expect(oracle("linked_list", "linked_list_delete", input, [])).not.toEqual({
      ok: true,
    });
  });

  it("checks the returned middle value", () => {
    const events: DraftEvent[] = [
      { type: "set_head", payload: { node: "n0" } },
      { type: "read_next", payload: { node: "n0", to: "n1" } },
      { type: "read_next", payload: { node: "n1", to: "n2" } },
      { type: "read_next", payload: { node: "n2", to: null } },
      { type: "read_value", payload: { node: "n1", value: 2 } },
      { type: "return", payload: { fn: "findMiddle", value: 2, depth: 0 } },
    ];
    const middleInput = { values: [1, 2, 3] };
    expect(
      oracle("linked_list", "linked_list_find_middle", middleInput, events),
    ).toEqual({ ok: true });

    const wrong = events.map((event) =>
      event.type === "return"
        ? { type: "return" as const, payload: { fn: "findMiddle", value: 3 } }
        : event,
    );
    const result = oracle(
      "linked_list",
      "linked_list_find_middle",
      middleInput,
      wrong,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("middle_result");
    }
  });
});

describe("stack/queue oracle", () => {
  it("accepts LIFO and rejects FIFO in a stack program", () => {
    const correct: DraftEvent[] = [
      { type: "push", payload: { value: 1 } },
      { type: "push", payload: { value: 2 } },
      { type: "push", payload: { value: 3 } },
      { type: "pop", payload: { value: 3 } },
      { type: "pop", payload: { value: 2 } },
      { type: "pop", payload: { value: 1 } },
    ];
    expect(
      oracle("stack_queue", "stack_push_pop", { values: [1, 2, 3] }, correct),
    ).toEqual({ ok: true });

    const wrong: DraftEvent[] = [
      { type: "push", payload: { value: 1 } },
      { type: "push", payload: { value: 2 } },
      { type: "pop", payload: { value: 1 } },
      { type: "pop", payload: { value: 2 } },
    ];
    const result = oracle(
      "stack_queue",
      "stack_push_pop",
      { values: [1, 2] },
      wrong,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("lifo_order");
    }
  });

  it("accepts FIFO and rejects LIFO in a queue program", () => {
    const correct: DraftEvent[] = [
      { type: "enqueue", payload: { value: 1 } },
      { type: "enqueue", payload: { value: 2 } },
      { type: "dequeue", payload: { value: 1 } },
      { type: "dequeue", payload: { value: 2 } },
    ];
    expect(
      oracle(
        "stack_queue",
        "queue_enqueue_dequeue",
        { values: [1, 2] },
        correct,
      ),
    ).toEqual({ ok: true });

    const wrong: DraftEvent[] = [
      { type: "enqueue", payload: { value: 1 } },
      { type: "enqueue", payload: { value: 2 } },
      { type: "dequeue", payload: { value: 2 } },
      { type: "dequeue", payload: { value: 1 } },
    ];
    const result = oracle(
      "stack_queue",
      "queue_enqueue_dequeue",
      { values: [1, 2] },
      wrong,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("fifo_order");
    }
  });
});

describe("graph oracle", () => {
  const input = {
    nodes: ["A", "B", "C"],
    edges: [
      ["A", "B"],
      ["B", "C"],
    ],
    start: "A",
  };

  it("accepts a correct BFS and rejects a bad dequeue", () => {
    const correct: DraftEvent[] = [
      { type: "enqueue", payload: { node: "A" } },
      { type: "dequeue", payload: { node: "A" } },
      { type: "visit", payload: { node: "A" } },
      { type: "discover", payload: { from: "A", to: "B", result: true } },
      { type: "enqueue", payload: { node: "B" } },
      { type: "dequeue", payload: { node: "B" } },
      { type: "visit", payload: { node: "B" } },
      { type: "discover", payload: { from: "B", to: "C", result: true } },
      { type: "enqueue", payload: { node: "C" } },
      { type: "dequeue", payload: { node: "C" } },
      { type: "visit", payload: { node: "C" } },
      { type: "dequeue", payload: { node: null } },
    ];
    expect(oracle("graph", "graph_bfs", input, correct)).toEqual({ ok: true });

    const wrong: DraftEvent[] = [
      { type: "enqueue", payload: { node: "A" } },
      { type: "enqueue", payload: { node: "B" } },
      { type: "dequeue", payload: { node: "B" } },
    ];
    const result = oracle("graph", "graph_bfs", input, wrong);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("dequeue_order");
    }
  });

  it("accepts a correct DFS and rejects a bad pop", () => {
    const correct: DraftEvent[] = [
      { type: "push", payload: { node: "A" } },
      { type: "pop", payload: { node: "A" } },
      { type: "visit", payload: { node: "A" } },
      { type: "discover", payload: { from: "A", to: "B", result: true } },
      { type: "push", payload: { node: "B" } },
      { type: "pop", payload: { node: "B" } },
      { type: "visit", payload: { node: "B" } },
      { type: "discover", payload: { from: "B", to: "C", result: true } },
      { type: "push", payload: { node: "C" } },
      { type: "pop", payload: { node: "C" } },
      { type: "visit", payload: { node: "C" } },
      { type: "pop", payload: { node: null } },
    ];
    expect(oracle("graph", "graph_dfs", input, correct)).toEqual({ ok: true });

    const wrong: DraftEvent[] = [
      { type: "push", payload: { node: "A" } },
      { type: "push", payload: { node: "B" } },
      { type: "pop", payload: { node: "A" } },
    ];
    const result = oracle("graph", "graph_dfs", input, wrong);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("pop_order");
    }
  });
});
