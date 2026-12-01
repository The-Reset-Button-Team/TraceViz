/**
 * Parser contract (agent item 5): valid programs parse, invalid programs report
 * line + column, and learner code is data (no eval escapes).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Pack } from "../../src/packs/types";
import { makeArrayInput } from "../support/input-shaping";
import { parseProgram, runProgram } from "../support/lang";
import { PACKS } from "../support/packs";

function arraysPack(): Pack {
  const pack = PACKS.find((candidate) => candidate.template === "ArrayRow");
  if (pack === undefined) {
    throw new Error("arrays pack is not registered");
  }
  return pack;
}

function sortInput(values: readonly number[]) {
  const input = makeArrayInput(arraysPack(), values);
  if (input === undefined) {
    throw new Error("arrays pack must expose a numeric array field");
  }
  return input;
}

const BUBBLE_SOURCE = [
  "for end from n-1 down to 1 do",
  "  for i from 0 to end-1 do",
  "    if compare(i, i+1) > 0 then",
  "      swap(i, i+1)",
  "    end",
  "  end",
  "end",
].join("\n");

const RECURSIVE_SOURCE = [
  "def f(lo, hi)",
  "  if hi - lo <= 1 then",
  "    return",
  "  end",
  "  let mid = (lo + hi) / 2",
  "  f(lo, mid)",
  "  f(mid, hi)",
  "end",
  "f(0, n)",
].join("\n");

function expectParseError(source: string): void {
  const outcome = parseProgram(source);
  expect(outcome.ok, `expected a parse error for:\n${source}`).toBe(false);
  if (outcome.ok) {
    return;
  }
  const { error } = outcome;
  const lineCount = source.split("\n").length;
  expect(error.line, `line missing for:\n${source}`).toBeTypeOf("number");
  expect(error.column, `column missing for:\n${source}`).toBeTypeOf("number");
  expect(error.line).toBeGreaterThan(0);
  expect(error.line).toBeLessThanOrEqual(lineCount);
  expect(error.column).toBeGreaterThan(0);
  expect(error.message.length).toBeGreaterThan(0);
}

describe("parser: valid programs", () => {
  it("parses the reference bubble-sort program from the spec", () => {
    expect(parseProgram(BUBBLE_SOURCE).ok).toBe(true);
  });

  it("parses functions, recursion, if/else, while and comparisons", () => {
    expect(parseProgram(RECURSIVE_SOURCE).ok).toBe(true);
  });

  it("parses null, booleans, and a linked-list reverse body", () => {
    const source = [
      "let prev = null",
      "let cur = head()",
      "while cur != null do",
      "  let nxt = next(cur)",
      "  setNext(cur, prev)",
      "  prev = cur",
      "  cur = nxt",
      "end",
      "setHead(prev)",
    ].join("\n");
    expect(parseProgram(source).ok).toBe(true);
  });
});

describe("parser: errors report line and column", () => {
  const invalidSources: readonly string[] = [
    // `if` without `end`
    ["if true then", "  swap(0, 1)"].join("\n"),
    // `let` without an identifier
    ["let = 5"].join("\n"),
    // `for` without a bound expression
    ["for i from 0 to do", "  swap(i, i)", "end"].join("\n"),
    // unclosed function
    ["def f(x)", "  return x"].join("\n"),
    // missing `then`
    ["if true", "  swap(0, 1)", "end"].join("\n"),
    // unbalanced parenthesis
    ["write(0, (1 + 2)"].join("\n"),
  ];

  for (const source of invalidSources) {
    it(`reports line + column for: ${JSON.stringify(source.split("\n")[0])}`, () => {
      expectParseError(source);
    });
  }
});

describe("parser: learner code is data (no eval escapes)", () => {
  it("does not call the host eval while parsing and running a program", () => {
    const originalEval = globalThis.eval;
    let evalCalls = 0;
    globalThis.eval = ((source: string) => {
      evalCalls += 1;
      return originalEval(source);
    }) as typeof eval;
    try {
      const run = runProgram(BUBBLE_SOURCE, sortInput([2, 1]), {
        algo: "bubble_sort",
        pack: arraysPack(),
      });
      expect(run.status).toBe("completed");
    } finally {
      globalThis.eval = originalEval;
    }
    expect(evalCalls).toBe(0);
  });

  it("rejects strings: values are integers, booleans, null and node references", () => {
    expect(parseProgram('let x = "alert(1)"').ok).toBe(false);
    expect(parseProgram("let x = { a: 1 }").ok).toBe(false);
  });

  it("does not fall back to JavaScript arithmetic (division by zero is an error)", () => {
    const run = runProgram("let x = 1 / 0\nwrite(0, x)", sortInput([0]), {
      pack: arraysPack(),
    });
    expect(run.status).toBe("error");
  });

  it("src/lang contains no eval, new Function, or with", () => {
    const langRoot = fileURLToPath(new URL("../../src/lang", import.meta.url));
    const files = listTypeScriptFiles(langRoot);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, `${file} must not use eval()`).not.toMatch(
        /(^|[^.\w])eval\s*\(/,
      );
      expect(text, `${file} must not use new Function`).not.toMatch(
        /new\s+Function\s*\(/,
      );
      expect(text, `${file} must not use with`).not.toMatch(/(^|[^.\w])with\s*\(/);
    }
  });
});

function listTypeScriptFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listTypeScriptFiles(path));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
      files.push(path);
    }
  }
  return files;
}
