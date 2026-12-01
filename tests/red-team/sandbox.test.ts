/**
 * Interpreter sandbox attacks (agent catalogue: "Interpreter sandbox").
 *
 * Every hostile program must end with a clean status (`completed`, `error` or
 * `limit`) and a reason for non-success. Nothing may throw out of executeSource,
 * hang, or mutate host globals.
 */

import { describe, expect, it } from "vitest";
import type { ExecutionResult } from "../../src/lang";
import {
  createInterpreter,
  parse,
  resumeInterpreter,
  executeSource,
} from "../../src/lang";
import { canonicalJson } from "../../src/vta/canonical";

const ARRAY_INPUT = { arr: [2, 1] };
const STATUSES = new Set(["completed", "error", "limit"]);

function run(source: string): ExecutionResult {
  return executeSource(source, { input: ARRAY_INPUT });
}

function assertClean(res: ExecutionResult): void {
  expect(STATUSES.has(res.status)).toBe(true);
  expect(res.summary.steps).toBeLessThanOrEqual(200_001);
  expect(res.events.length).toBeLessThanOrEqual(5_000);
  if (res.status !== "completed") {
    expect(res.failure).not.toBeNull();
    expect(res.failure?.message.length).toBeGreaterThan(0);
  }
}

type Scenario = {
  readonly name: string;
  readonly source: string;
  readonly expected: "completed" | "error" | "limit" | "any";
};

const deepNest = (depth: number): string =>
  "for i from 0 to 0 do\n".repeat(depth) +
  "swap(0, 1)\n" +
  "end\n".repeat(depth);

const SCENARIOS: readonly Scenario[] = [
  { name: "infinite while loop", source: "while true do\nend", expected: "limit" },
  {
    name: "huge for range",
    source: "for i from 0 to 1000000000000 do\nend",
    expected: "limit",
  },
  {
    name: "exponential double loop",
    source:
      "for i from 0 to 50000 do\n  for j from 0 to 50000 do\n    swap(0, 1)\n  end\nend",
    expected: "limit",
  },
  {
    name: "mutual recursion bomb",
    source: [
      "def a(x)",
      "  b(x)",
      "end",
      "def b(x)",
      "  a(x)",
      "end",
      "a(1)",
    ].join("\n"),
    expected: "limit",
  },
  {
    name: "deeply nested blocks (over the parse nesting limit)",
    source: deepNest(300),
    expected: "error",
  },
  {
    name: "nested loops within the limits",
    source: deepNest(100),
    expected: "completed",
  },
  {
    name: "addition overflow",
    source: "let x = 9007199254740991 + 1",
    expected: "error",
  },
  {
    name: "multiplication overflow",
    source: "let x = 9007199254740991 * 2",
    expected: "error",
  },
  {
    name: "loop counter overflow",
    source: "for i from 9007199254740990 to 9007199254740991 do\n  swap(0, 1)\nend",
    expected: "error",
  },
  {
    name: "division by zero",
    source: "let x = 1 / 0",
    expected: "error",
  },
  {
    name: "JavaScript-looking string",
    source: "constructor.constructor('return 1')()",
    expected: "error",
  },
  {
    name: "unicode identifier",
    source: "let é = 1",
    expected: "error",
  },
  {
    name: "right-to-left identifier",
    source: "let ا = 1",
    expected: "error",
  },
  {
    name: "emoji inside a comment",
    source: "# 🙂 zero​width comment\nswap(0, 1)",
    expected: "completed",
  },
  {
    name: "very long single line",
    source: "let x = " + "1 + ".repeat(20_000) + "1",
    expected: "any",
  },
  {
    name: "start greater than end runs zero times",
    source: "for i from 3 to 1 do\n  swap(0, 1)\nend",
    expected: "completed",
  },
  {
    name: "non-boolean while condition",
    source: "while 1 do\nend",
    expected: "error",
  },
  {
    name: "undefined variable",
    source: "let x = nope + 1",
    expected: "error",
  },
  {
    name: "arity mismatch",
    source: "compare(0)",
    expected: "error",
  },
  {
    name: "out-of-range read",
    source: "let x = read(99)",
    expected: "error",
  },
  {
    name: "assignment to a non-array",
    source: "let x = 1\nx[0] = 2",
    expected: "error",
  },
];

describe("sandbox: hostile programs terminate cleanly", () => {
  for (const scenario of SCENARIOS) {
    it(scenario.name, () => {
      let res: ExecutionResult | undefined;
      expect(() => {
        res = run(scenario.source);
      }).not.toThrow();
      if (res === undefined) {
        throw new Error(`scenario '${scenario.name}' produced no result`);
      }
      assertClean(res);
      if (scenario.expected !== "any") {
        expect(res.status).toBe(scenario.expected);
      }
      // Host globals are untouched: no variable leak, no prototype pollution.
      expect("x" in globalThis).toBe(false);
      expect(Object.prototype).toBe(Object.getPrototypeOf({}));
      expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
    });
  }
});

describe("sandbox: determinism and resume", () => {
  it("the same program and input produce the same events", () => {
    const source = "for i from 0 to n-1 do\n  if compare(0, i) > 0 then\n    swap(0, i)\n  end\nend";
    const first = run(source);
    const second = run(source);
    expect(canonicalJson(first.events)).toBe(canonicalJson(second.events));
    expect(canonicalJson(first.final_state)).toBe(
      canonicalJson(second.final_state),
    );
  });

  it("state can be serialized, resumed and finished with the same events", () => {
    const parsed = parse("for i from 0 to n-1 do\n  swap(0, i)\nend");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    const direct = createInterpreter(parsed.program, { input: ARRAY_INPUT }).run();
    const interpreter = createInterpreter(parsed.program, { input: ARRAY_INPUT });
    for (let tick = 0; tick < 2; tick += 1) {
      interpreter.tick();
    }
    const serialized = JSON.parse(
      JSON.stringify(interpreter.getState()),
    ) as ReturnType<typeof interpreter.getState>;
    const resumed = resumeInterpreter(parsed.program, serialized, {
      input: ARRAY_INPUT,
    }).run();
    expect(resumed.status).toBe(direct.status);
    expect(canonicalJson(resumed.events)).toBe(canonicalJson(direct.events));
    expect(canonicalJson(resumed.final_state)).toBe(
      canonicalJson(direct.final_state),
    );
  });
});

describe("sandbox: prototype-shaped identifiers", () => {
  it.fails("binds and reads an identifier named __proto__", () => {
    // ESCAPE: frame env and globals are plain objects, so `__proto__`
    // assignment hits the prototype setter and lookup returns the prototype.
    const res = run(
      "let __proto__ = 5\nif __proto__ == 5 then\n  swap(0, 1)\nend",
    );
    expect(res.status).toBe("completed");
    expect(res.events.some((event) => event.type === "swap")).toBe(true);
  });

  it.fails("accepts a function named __proto__", () => {
    // ESCAPE: the parser's function table is a plain object, so the duplicate
    // check sees Object.prototype's __proto__ and rejects a fresh definition.
    const parsed = parse("def __proto__(x)\n  return x\nend\n__proto__(1)");
    expect(parsed.ok).toBe(true);
  });

  it.fails("accepts a function named constructor", () => {
    // ESCAPE: same plain-object duplicate check against Object.prototype.constructor.
    const parsed = parse("def constructor(x)\n  return x\nend\nconstructor(1)");
    expect(parsed.ok).toBe(true);
  });

  it("binds and reads an ordinary identifier", () => {
    const res = run("let value = 5\nif value == 5 then\n  swap(0, 1)\nend");
    expect(res.status).toBe("completed");
    expect(res.events.some((event) => event.type === "swap")).toBe(true);
  });
});
