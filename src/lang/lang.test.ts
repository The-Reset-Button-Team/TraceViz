import { describe, expect, it } from "vitest";

import {
  bfsProgram,
  binarySearchProgram,
  bubbleSortProgram,
  createInterpreter,
  executeSource,
  parse,
  resumeInterpreter,
  tokenize,
  type ExecutionResult,
  type InterpreterState,
  type RunOptions,
} from "./index";
import type { TraceEvent } from "../vta/types";
import type { Pack, ProgramEntry } from "../packs/types";
import { arraysPack } from "../packs/arrays";
import { graphPack } from "../packs/graph";
import { linkedListPack } from "../packs/linked_list";
import { stackQueuePack } from "../packs/stack_queue";

function run(source: string, options?: RunOptions): ExecutionResult {
  return executeSource(source, options);
}

function types(events: readonly TraceEvent[]): string[] {
  return events.map((event) => event.type);
}

function payloadString(event: TraceEvent, key: string): string {
  const value = event.payload[key];
  return typeof value === "string" ? value : String(value);
}

function packProgram(pack: Pack, id: string): ProgramEntry {
  const program = pack.programs.find((entry) => entry.id === id);
  if (program === undefined) {
    throw new Error(`pack ${pack.id} has no program ${id}`);
  }
  return program;
}

describe("lexer", () => {
  it("tracks line and column for every token", () => {
    const result = tokenize("let x = 12\n# note\nx = x + 1");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const letToken = result.tokens[0];
    const xTokens = result.tokens.filter((token) => token.text === "x");
    expect(letToken?.line).toBe(1);
    expect(letToken?.column).toBe(1);
    expect(xTokens[0]?.line).toBe(1);
    expect(xTokens[1]?.line).toBe(3);
    expect(xTokens[1]?.column).toBe(1);
  });

  it("reports unknown characters with a position", () => {
    const result = tokenize("let x = @");
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error.line).toBe(1);
    expect(result.error.column).toBe(9);
    expect(result.error.message).toContain("Unexpected character");
  });
});

describe("parser", () => {
  it("parses every reference program", () => {
    for (const program of [bubbleSortProgram, binarySearchProgram, bfsProgram]) {
      const parsed = parse(program.source);
      expect(parsed.ok, program.id).toBe(true);
    }
  });

  it("accepts `end` as the loop variable used by the contract sample", () => {
    const parsed = parse(bubbleSortProgram.source);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    const first = parsed.program.blocks[0]?.[0];
    expect(first?.kind).toBe("for");
    if (first?.kind === "for") {
      expect(first.varName).toBe("end");
      expect(first.step).toBe(-1);
    }
  });

  it("reports a missing block terminator with line and column", () => {
    const parsed = parse("if true then\n  let x = 1\n");
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.error.message).toContain("Expected 'else' or 'end'");
    expect(parsed.error.line).toBe(3);
  });

  it("reports an unexpected token in an expression", () => {
    const parsed = parse("let x = )");
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.error.line).toBe(1);
    expect(parsed.error.column).toBe(9);
  });
});

describe("interpreter: arrays", () => {
  it("bubble sort finishes sorted with compare and swap evidence", () => {
    const input = [5, 2, 4, 1, 3];
    const result = run(bubbleSortProgram.source, { input: { arr: input } });
    expect(result.ok).toBe(true);
    expect(result.status).toBe("completed");
    expect(result.final_state["arr"]).toEqual([1, 2, 3, 4, 5]);
    const eventTypes = types(result.events);
    expect(eventTypes).toContain("compare");
    expect(eventTypes).toContain("swap");
    expect(eventTypes).toContain("mark_sorted");
    result.events.forEach((event, index) => {
      expect(event.seq).toBe(index);
      expect(event.event_id).toBe(`ev_${String(index).padStart(4, "0")}`);
      expect(typeof event.source_ref?.line).toBe("number");
    });
    expect(input).toEqual([5, 2, 4, 1, 3]);
  });

  it("swap payloads assert pre-state and post-state", () => {
    const result = run(bubbleSortProgram.source, { input: { arr: [2, 1] } });
    const swap = result.events.find((event) => event.type === "swap");
    expect(swap).toBeDefined();
    expect(swap?.payload["before"]).toEqual([2, 1]);
    expect(swap?.payload["after"]).toEqual([1, 2]);
  });

  it("binary search reports found for a present target", () => {
    const result = run(binarySearchProgram.source, {
      input: { arr: [1, 3, 5, 7, 9], target: 7 },
    });
    expect(result.status).toBe("completed");
    const eventTypes = types(result.events);
    expect(eventTypes).toContain("set_range");
    expect(eventTypes).toContain("probe");
    expect(eventTypes).toContain("found");
    expect(eventTypes).not.toContain("not_found");
    const found = result.events.find((event) => event.type === "found");
    expect(found?.payload["index"]).toBe(3);
  });

  it("binary search reports not_found for an absent target", () => {
    const result = run(binarySearchProgram.source, {
      input: { arr: [1, 3, 5, 7, 9], target: 4 },
    });
    expect(result.status).toBe("completed");
    expect(types(result.events)).toContain("not_found");
    expect(types(result.events)).not.toContain("found");
  });

  it("index assignment emits a write event and updates the array", () => {
    const result = run("arr[0] = 9", { input: { arr: [1, 2] } });
    expect(result.status).toBe("completed");
    expect(result.final_state["arr"]).toEqual([9, 2]);
    expect(result.events[0]?.type).toBe("write");
    expect(result.events[0]?.payload["old_value"]).toBe(1);
    expect(result.events[0]?.payload["new_value"]).toBe(9);
  });

  it("treats division as integer floor division", () => {
    const result = run("arr[0] = 7 / 2", { input: { arr: [0] } });
    expect(result.final_state["arr"]).toEqual([3]);
  });

  it("reads past the end of an array as null", () => {
    const source = ["if arr[99] == null then", "  arr[0] = 1", "end"].join("\n");
    const result = run(source, { input: { arr: [0] } });
    expect(result.status).toBe("completed");
    expect(result.final_state["arr"]).toEqual([1]);
  });
});

describe("interpreter: graph", () => {
  it("bfs enqueues each reachable node exactly once", () => {
    const result = run(bfsProgram.source, {
      input: {
        nodes: ["A", "B", "C", "D"],
        edges: [
          ["A", "B"],
          ["A", "C"],
          ["B", "D"],
        ],
        start: "A",
      },
    });
    expect(result.status).toBe("completed");
    const enqueued = result.events
      .filter((event) => event.type === "enqueue")
      .map((event) => payloadString(event, "node"));
    expect(enqueued).toEqual(["A", "B", "C", "D"]);
    const visited = result.events
      .filter((event) => event.type === "visit")
      .map((event) => payloadString(event, "node"));
    expect(visited).toEqual(["A", "B", "C", "D"]);
    const discovered = result.events
      .filter((event) => event.type === "discover")
      .map((event) => `${payloadString(event, "from")}->${payloadString(event, "to")}`);
    expect(discovered).toEqual(["A->B", "A->C", "B->D"]);
  });

  it("handles a single-node graph with no edges", () => {
    const result = run(bfsProgram.source, {
      input: { nodes: ["A"], edges: [], start: "A" },
    });
    expect(result.status).toBe("completed");
    expect(types(result.events)).toEqual(["enqueue", "dequeue", "visit"]);
  });
});

describe("interpreter: functions", () => {
  const factorial = [
    "def fact(k)",
    "  if k <= 1 then",
    "    return 1",
    "  end",
    "  return k * fact(k - 1)",
    "end",
    "let answer = fact(4)",
    "arr[0] = answer",
  ].join("\n");

  it("supports recursion and user calls inside expressions", () => {
    const result = run(factorial, { input: { arr: [0] } });
    expect(result.status).toBe("completed");
    expect(result.final_state["arr"]).toEqual([24]);
    const calls = result.events.filter((event) => event.type === "call");
    const returns = result.events.filter((event) => event.type === "return");
    expect(calls).toHaveLength(4);
    expect(returns).toHaveLength(4);
    expect(calls[0]?.payload["fn"]).toBe("fact");
    // Contract convention: the first user call is depth 0, i.e. `depth` equals
    // the call-stack length before the push (red-team E13/E14).
    expect(calls[0]?.payload["depth"]).toBe(0);
    expect(calls[3]?.payload["depth"]).toBe(3);
    for (const event of [...calls, ...returns]) {
      expect(typeof event.source_ref?.line).toBe("number");
    }
    // Returns unwind deepest-first, each naming the frame it closes.
    expect(returns.map((event) => event.payload["depth"])).toEqual([3, 2, 1, 0]);
  });

  it("ends with status limit when call depth is exceeded", () => {
    const source = ["def f(k)", "  return f(k + 1)", "end", "f(0)"].join("\n");
    const result = run(source, { limits: { maxCallDepth: 3 } });
    expect(result.status).toBe("limit");
    expect(result.failure?.code).toBe("call_depth");
  });

  it("emits a range on calls when rangeParams name two parameters", () => {
    const source = ["def span(lo, hi)", "  return hi - lo", "end", "span(1, 5)"].join(
      "\n",
    );
    const result = run(source, { rangeParams: ["lo", "hi"] });
    const call = result.events.find((event) => event.type === "call");
    expect(call?.payload["range"]).toEqual({ lo: 1, hi: 5 });
  });
});

describe("interpreter: prototype-shaped identifiers", () => {
  it("binds and reads a variable named __proto__", () => {
    const result = run(
      "let __proto__ = 5\nif __proto__ == 5 then\n  swap(0, 1)\nend",
      { input: { arr: [2, 1] } },
    );
    expect(result.status).toBe("completed");
    expect(result.events.some((event) => event.type === "swap")).toBe(true);
    expect(Object.hasOwn(Object.prototype, "__proto__")).toBe(true);
  });

  it("defines and calls functions named __proto__ and constructor", () => {
    for (const name of ["__proto__", "constructor"]) {
      const source = [
        `def ${name}(x)`,
        "  return x + 1",
        "end",
        `let answer = ${name}(1)`,
        "arr[0] = answer",
      ].join("\n");
      const result = run(source, { input: { arr: [0] } });
      expect(result.status, name).toBe("completed");
      expect(result.final_state["arr"], name).toEqual([2]);
    }
  });

  it("keeps __proto__ bindings across a serialize and resume", () => {
    const source =
      "let __proto__ = 5\nif __proto__ == 5 then\n  swap(0, 1)\nend";
    const parsed = parse(source);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    const direct = createInterpreter(parsed.program, {
      input: { arr: [2, 1] },
    }).run();
    const interpreter = createInterpreter(parsed.program, {
      input: { arr: [2, 1] },
    });
    for (let tick = 0; tick < 2; tick += 1) {
      interpreter.tick();
    }
    const serialized = JSON.parse(
      JSON.stringify(interpreter.getState()),
    ) as InterpreterState;
    const resumed = resumeInterpreter(parsed.program, serialized, {
      input: { arr: [2, 1] },
    }).run();
    expect(resumed.status).toBe("completed");
    expect(resumed.events.some((event) => event.type === "swap")).toBe(true);
    expect(resumed.events).toEqual(direct.events);
  });
});

describe("interpreter: limits and errors", () => {
  it("stops an infinite loop with status limit", () => {
    const result = run("while true do\nend", { limits: { maxSteps: 40 } });
    expect(result.status).toBe("limit");
    expect(result.failure?.code).toBe("step_limit");
  });

  it("stops at the event limit without emitting an extra event", () => {
    const result = run("while true do\n  compare(0, 0)\nend", {
      input: { arr: [1] },
      limits: { maxEvents: 10 },
    });
    expect(result.status).toBe("limit");
    expect(result.failure?.code).toBe("event_limit");
    expect(result.events).toHaveLength(10);
  });

  it("reports division by zero as an error", () => {
    const result = run("let x = 1 / 0");
    expect(result.status).toBe("error");
    expect(result.failure?.code).toBe("division_by_zero");
  });

  it("reports an undefined variable as an error", () => {
    const result = run("let x = missing + 1");
    expect(result.status).toBe("error");
    expect(result.failure?.code).toBe("undefined_variable");
  });

  it("enforces the array length limit", () => {
    const result = run("let x = 1", {
      input: { arr: Array.from({ length: 33 }, (_, index) => index) },
    });
    expect(result.status).toBe("limit");
    expect(result.failure?.code).toBe("array_too_long");
  });

  it("returns parse errors as data with line and column", () => {
    const result = run("let x = ");
    expect(result.ok).toBe(false);
    expect(result.status).toBe("error");
    expect(result.failure?.code).toBe("parse_error");
    expect(result.parseError?.line).toBe(1);
    expect(result.events).toHaveLength(0);
  });

  it("reports an unknown builtin as an error", () => {
    const result = run("mystery(1)");
    expect(result.status).toBe("error");
    expect(result.failure?.code).toBe("unknown_function");
  });
});

describe("interpreter: overrides and determinism", () => {
  it("forces a builtin decision and keeps the payload consistent", () => {
    const source = [
      "if compare(0, 1) > 0 then",
      "  swap(0, 1)",
      "end",
    ].join("\n");
    const result = run(source, {
      input: { arr: [1, 2] },
      overrides: [{ kind: "decision", atBuiltinCall: 0, returnValue: 1 }],
    });
    expect(result.status).toBe("completed");
    expect(result.events[0]?.type).toBe("compare");
    expect(result.events[0]?.payload["result"]).toBe(1);
    expect(types(result.events)).toContain("swap");
    expect(result.final_state["arr"]).toEqual([2, 1]);
  });

  it("is deterministic for the same program and input", () => {
    const options: RunOptions = { input: { arr: [3, 1, 2] } };
    const first = run(bubbleSortProgram.source, options);
    const second = run(bubbleSortProgram.source, options);
    expect(first.events).toEqual(second.events);
    expect(first.final_state).toEqual(second.final_state);
  });
});

describe("pack integration: canonical state", () => {
  it("runs the arrays bubble program on canonical `array` state", () => {
    const program = packProgram(arraysPack, "bubble_sort");
    const input = { array: [5, 2, 4, 1, 3], target: 3 };
    const result = run(program.source, {
      input,
      initialData: arraysPack.initState(input),
      reducers: arraysPack.reducers,
      rangeParams: program.rangeParams ?? null,
    });
    expect(result.status).toBe("completed");
    expect(result.final_state["array"]).toEqual([1, 2, 3, 4, 5]);
    expect(types(result.events)).toContain("swap");
  });

  it("runs the arrays binary search program on canonical state", () => {
    const program = packProgram(arraysPack, "binary_search");
    const input = { array: [1, 3, 5, 7, 9], target: 7 };
    const result = run(program.source, {
      input,
      initialData: arraysPack.initState(input),
      reducers: arraysPack.reducers,
      rangeParams: program.rangeParams ?? null,
    });
    expect(result.status).toBe("completed");
    expect(result.final_state["found"]).toBe(3);
    expect(types(result.events)).toContain("found");
  });

  it("runs the graph BFS program with for-in over neighbors", () => {
    const program = packProgram(graphPack, "graph_bfs");
    const input = {
      nodes: ["A", "B", "C", "D"],
      edges: [
        ["A", "B"],
        ["A", "C"],
        ["B", "D"],
      ],
      start: "A",
    };
    const result = run(program.source, {
      input,
      initialData: graphPack.initState(input),
      reducers: graphPack.reducers,
    });
    expect(result.status).toBe("completed");
    const enqueued = result.events
      .filter((event) => event.type === "enqueue")
      .map((event) => payloadString(event, "node"));
    expect(enqueued).toEqual(["A", "B", "C", "D"]);
    const visited = result.events
      .filter((event) => event.type === "visit")
      .map((event) => payloadString(event, "node"));
    expect(visited).toEqual(["A", "B", "C", "D"]);
  });

  it("runs the linked-list reverse program with pack builtins", () => {
    const program = packProgram(linkedListPack, "linked_list_reverse");
    const input = { values: [1, 2, 3], index: 0, value: 9 };
    const result = run(program.source, {
      input,
      initialData: linkedListPack.initState(input),
      reducers: linkedListPack.reducers,
    });
    expect(result.status).toBe("completed");
    expect(result.final_state["head"]).toBe("n2");
    const nodes = result.final_state["nodes"] as Record<
      string,
      { value: number; next: string | null }
    >;
    expect(nodes["n2"]?.next).toBe("n1");
    expect(nodes["n1"]?.next).toBe("n0");
    expect(nodes["n0"]?.next).toBeNull();
  });

  it("binds arr and n from pack input for the stack program", () => {
    const program = packProgram(stackQueuePack, "stack_push_pop");
    const input = { values: [1, 2, 3] };
    const result = run(program.source, {
      input,
      initialData: stackQueuePack.initState(input),
      reducers: stackQueuePack.reducers,
      builtins: stackQueuePack.builtins,
    });
    expect(result.status).toBe("completed");
    expect(result.final_state["stack"]).toEqual([]);
    const pushed = result.events
      .filter((event) => event.type === "push")
      .map((event) => event.payload["value"]);
    const popped = result.events
      .filter((event) => event.type === "pop")
      .map((event) => event.payload["value"]);
    expect(pushed).toEqual([1, 2, 3]);
    expect(popped).toEqual([3, 2, 1]);
  });

  it("binds arr and n from pack input for the queue program", () => {
    const program = packProgram(stackQueuePack, "queue_enqueue_dequeue");
    const input = { values: [1, 2, 3] };
    const result = run(program.source, {
      input,
      initialData: stackQueuePack.initState(input),
      reducers: stackQueuePack.reducers,
      builtins: stackQueuePack.builtins,
    });
    expect(result.status).toBe("completed");
    expect(result.final_state["queue"]).toEqual([]);
    const dequeued = result.events
      .filter((event) => event.type === "dequeue")
      .map((event) => event.payload["value"]);
    expect(dequeued).toEqual([1, 2, 3]);
  });

  it("iterates an array value with for-in and returns null past the end", () => {
    const source = [
      "enqueue(start)",
      "let v = dequeue()",
      "let count = 0",
      "for u in neighbors(v) do",
      "  discover(v, u)",
      "  enqueue(u)",
      "  count = count + 1",
      "end",
      "arr[0] = count",
    ].join("\n");
    const result = run(source, {
      input: {
        nodes: ["A", "B", "C"],
        edges: [
          ["A", "B"],
          ["A", "C"],
        ],
        start: "A",
        arr: [0],
      },
    });
    expect(result.status).toBe("completed");
    expect(result.final_state["arr"]).toEqual([2]);
    const enqueued = result.events
      .filter((event) => event.type === "enqueue")
      .map((event) => payloadString(event, "node"));
    expect(enqueued).toEqual(["A", "B", "C"]);
  });
});

describe("interpreter: checkpoints", () => {
  it("resumes from a JSON snapshot with identical events", () => {
    const options: RunOptions = { input: { arr: [4, 3, 2, 1] } };
    const parsed = parse(bubbleSortProgram.source);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }

    const machine = createInterpreter(parsed.program, options);
    for (let step = 0; step < 25; step += 1) {
      machine.tick();
    }
    const snapshot = JSON.parse(
      JSON.stringify(machine.getState()),
    ) as InterpreterState;
    const resumed = resumeInterpreter(parsed.program, snapshot, options);
    const resumedResult = resumed.run();
    const directResult = createInterpreter(parsed.program, options).run();

    expect(resumedResult.events).toEqual(directResult.events);
    expect(resumedResult.final_state).toEqual(directResult.final_state);
    expect(resumedResult.status).toBe("completed");
  });
});
