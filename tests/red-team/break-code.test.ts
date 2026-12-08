/**
 * Break-the-Code sweep (agent catalogue: "Break the Code").
 *
 * For every reference program: 50 automatic mutations. Each mutant must be
 * either (a) flagged failing by execution/status or by the pack oracle with a
 * human-readable reason, or (b) proven equivalent on 200 inputs.
 *
 * Sorting programs are checked on deliberately unsorted arrays. The shipped
 * `arrays.generateInput` is non-decreasing (binary-search compatible), which
 * would let a no-op sort look equivalent; the Workbench shuffles for this same
 * reason (see stage-handoffs.test.ts).
 */

import { describe, expect, it } from "vitest";
import type { Pack, ProgramEntry } from "../../src/packs/types";
import type { Input, Run } from "../../src/vta/types";
import { PACKS } from "../../src/packs/registry";
import { makeRandom, randomInt } from "../../src/packs/util";
import { runProgram } from "../support/lang";
import { canonicalJson } from "../../src/vta/canonical";

const INPUTS = 200;
const MUTANTS = 50;

const SORTING = new Set([
  "bubble_sort",
  "insertion_sort",
  "merge_sort",
  "quick_sort",
]);

type MutantRun =
  | { readonly kind: "run"; readonly run: Run }
  | { readonly kind: "threw"; readonly message: string };

function replaceAt(
  source: string,
  index: number,
  length: number,
  text: string,
): string {
  return source.slice(0, index) + text + source.slice(index + length);
}

function mutationsOf(source: string): string[] {
  const out = new Set<string>();
  const add = (candidate: string): void => {
    if (candidate.trim().length > 0 && candidate !== source) {
      out.add(candidate);
    }
  };
  const lines = source.split("\n");

  // 1. structural edits: delete / duplicate / swap adjacent lines
  for (let index = 0; index < lines.length; index += 1) {
    if ((lines[index] ?? "").trim().length === 0) {
      continue;
    }
    add(lines.filter((_, position) => position !== index).join("\n"));
  }
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line === undefined || line.trim().length === 0) {
      continue;
    }
    add([...lines.slice(0, index + 1), line, ...lines.slice(index + 1)].join("\n"));
  }
  for (let index = 0; index < lines.length - 1; index += 1) {
    const current = lines[index];
    const next = lines[index + 1];
    if (
      current === undefined ||
      next === undefined ||
      current.trim().length === 0 ||
      next.trim().length === 0
    ) {
      continue;
    }
    const swapped = [...lines];
    swapped[index] = next;
    swapped[index + 1] = current;
    add(swapped.join("\n"));
  }

  // 2. integer literal edits
  const literals = [...source.matchAll(/(?<![A-Za-z_])\d+(?![A-Za-z_])/g)];
  for (const match of literals) {
    const index = match.index;
    if (index === undefined) {
      continue;
    }
    const value = Number(match[0]);
    for (const next of [value + 1, value + 2, value - 1, value - 2]) {
      if (next >= 0) {
        add(replaceAt(source, index, match[0].length, String(next)));
      }
    }
  }

  // 3. operator edits
  const operators: readonly (readonly [string, string])[] = [
    [">=", ">"],
    [">", ">="],
    ["<=", "<"],
    ["<", "<="],
    ["==", "!="],
    ["!=", "=="],
    ["+", "-"],
    ["-", "+"],
    ["*", "/"],
    ["and", "or"],
    ["or", "and"],
  ];
  for (const [from, to] of operators) {
    let index = source.indexOf(from);
    while (index >= 0) {
      add(replaceAt(source, index, from.length, to));
      index = source.indexOf(from, index + from.length);
    }
  }

  // 4. identifier / keyword edits
  const identifiers = [...source.matchAll(/\b[A-Za-z_][A-Za-z0-9_]*\b/g)];
  for (const match of identifiers) {
    const index = match.index;
    if (index === undefined) {
      continue;
    }
    for (const replacement of ["0", "1", "n", "null"]) {
      add(replaceAt(source, index, match[0].length, replacement));
    }
  }

  // 5. truncations
  for (let count = 1; count < lines.length; count += 1) {
    add(lines.slice(0, count).join("\n"));
  }

  return [...out];
}

function inputFor(pack: Pack, program: ProgramEntry, seed: number): Input {
  if (!SORTING.has(program.id)) {
    return pack.generateInput(seed);
  }
  // Deterministic, deliberately unsorted array (length 2..12).
  const random = makeRandom(seed + 1_000);
  const size = 2 + (seed % 11);
  const arr = Array.from({ length: size }, () => randomInt(random, -9, 9));
  for (let index = arr.length - 1; index > 0; index -= 1) {
    const swapAt = randomInt(random, 0, index);
    const value = arr[index];
    const other = arr[swapAt];
    if (value !== undefined && other !== undefined) {
      arr[index] = other;
      arr[swapAt] = value;
    }
  }
  return { arr };
}

function runMutant(
  pack: Pack,
  program: ProgramEntry,
  source: string,
  input: Input,
): MutantRun {
  try {
    return {
      kind: "run",
      run: runProgram(source, input, { algo: program.id, pack }),
    };
  } catch (error) {
    return {
      kind: "threw",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

/** What the pack's correctness class cares about. */
function semanticResult(pack: Pack, run: Run): string {
  if (pack.template === "ArrayRow") {
    const array = run.final_state["array"] ?? run.final_state["arr"];
    if (Array.isArray(array)) {
      return canonicalJson(array);
    }
    return canonicalJson(run.final_state);
  }
  if (pack.template === "Transactions") {
    // A lock/operation reorder that preserves the final variables, statuses
    // and conflict graph is a genuinely equivalent schedule; the exact op
    // order is presentation, not semantics.
    return canonicalJson({
      variables: run.final_state["variables"],
      transactions: run.final_state["transactions"],
      conflicts: run.final_state["conflicts"],
    });
  }
  return canonicalJson(run.final_state);
}

function describeMutant(source: string): string {
  const text = source.length > 320 ? `${source.slice(0, 320)}...` : source;
  return JSON.stringify(text);
}

type Sweep = {
  readonly detected: number;
  readonly equivalent: number;
  readonly unexplained: number;
};

function sweep(pack: Pack, program: ProgramEntry): Sweep {
  const inputs = Array.from({ length: INPUTS }, (_, seed) =>
    inputFor(pack, program, seed),
  );
  const references: Run[] = [];
  for (const input of inputs) {
    const result = runMutant(pack, program, program.source, input);
    if (result.kind === "threw") {
      throw new Error(
        `reference ${program.id} threw: ${result.message}`,
      );
    }
    expect(result.run.status, `${program.id} reference status`).toBe(
      "completed",
    );
    expect(
      pack.oracle(input, result.run).ok,
      `${program.id} reference oracle`,
    ).toBe(true);
    references.push(result.run);
  }

  const mutants = mutationsOf(program.source);
  expect(
    mutants.length,
    `${program.id} produced only ${String(mutants.length)} mutations`,
  ).toBeGreaterThanOrEqual(MUTANTS);

  let detected = 0;
  let equivalent = 0;
  let unexplained = 0;

  for (const mutant of mutants.slice(0, MUTANTS)) {
    let judged = false;
    let differs = false;
    for (let seed = 0; seed < inputs.length; seed += 1) {
      const input = inputs[seed] as Input;
      const reference = references[seed] as Run;
      const result = runMutant(pack, program, mutant, input);

      if (result.kind === "threw") {
        if (result.message.length === 0) {
          unexplained += 1;
        }
        judged = true;
        break;
      }
      const run = result.run;
      if (run.status !== "completed") {
        if ((run.failure?.message ?? "").length === 0) {
          unexplained += 1;
        }
        judged = true;
        break;
      }
      const verdict = pack.oracle(input, run);
      if (!verdict.ok) {
        if ((verdict.message ?? verdict.code ?? "").length === 0) {
          unexplained += 1;
        }
        judged = true;
        break;
      }
      if (semanticResult(pack, run) !== semanticResult(pack, reference)) {
        differs = true;
      }
    }

    if (judged) {
      detected += 1;
      continue;
    }
    if (differs) {
      throw new Error(
        `oracle escape: ${pack.id}/${program.id} mutant accepted but differs from the reference on the 200 inputs\n${describeMutant(mutant)}`,
      );
    }
    equivalent += 1;
  }

  return { detected, equivalent, unexplained };
}

for (const pack of PACKS) {
  describe(`break the code: ${pack.id}`, () => {
    for (const program of pack.programs) {
      it(`${program.id}: 50 mutants flagged or equivalent on 200 inputs`, () => {
        const result = sweep(pack, program);
        expect(result.detected + result.equivalent).toBe(MUTANTS);
        expect(result.detected).toBeGreaterThan(0);
        expect(result.unexplained).toBe(0);
      }, 120_000);
    }
  });
}
