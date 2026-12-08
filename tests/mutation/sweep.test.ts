/**
 * Mutation sweep (agent item 8).
 *
 * For every reference program, apply 30 automatic mutations and require each
 * mutant to be either rejected by the pack oracle or genuinely identical to the
 * reference on 200 seeded inputs. A mutant that differs but is still accepted is
 * an oracle escape and fails with the mutant source in the message.
 */
import { describe, expect, it } from "vitest";
import type { Pack, ProgramEntry } from "../../src/packs/types";
import type { Run } from "../../src/vta/types";
import { findNumberArrayField } from "../support/introspection";
import { runProgram } from "../support/lang";
import { PACKS } from "../support/packs";
import { oracleOk } from "../support/resolve";
import { canonicalJson } from "../support/vta";

const SEEDS = 200;
const MUTANTS_PER_PROGRAM = 30;

function optionFor(pack: Pack, program: ProgramEntry): { algo: string; pack: Pack } {
  return { algo: program.id, pack };
}

function runOrUndefined(
  pack: Pack,
  program: ProgramEntry,
  source: string,
  seed: number,
): Run | undefined {
  try {
    return runProgram(source, pack.generateInput(seed), optionFor(pack, program));
  } catch {
    return undefined;
  }
}

function replaceAt(source: string, index: number, length: number, text: string): string {
  return source.slice(0, index) + text + source.slice(index + length);
}

function mutationsOf(source: string): string[] {
  const out = new Set<string>();
  const add = (candidate: string): void => {
    if (candidate.trim().length > 0 && candidate !== source) {
      out.add(candidate);
    }
  };

  const operators: readonly [string, string][] = [
    [">=", ">"],
    [">", ">="],
    ["<=", "<"],
    ["<", "<="],
    ["==", "!="],
    ["!=", "=="],
    ["and", "or"],
    ["or", "and"],
    ["true", "false"],
    ["false", "true"],
  ];
  let operatorBudget = 16;
  for (const [from, to] of operators) {
    let index = source.indexOf(from);
    while (index >= 0 && operatorBudget > 0) {
      add(replaceAt(source, index, from.length, to));
      operatorBudget -= 1;
      index = source.indexOf(from, index + from.length);
    }
  }

  const literals = [...source.matchAll(/(?<![A-Za-z_])\d+(?![A-Za-z_])/g)];
  let literalBudget = 10;
  for (const match of literals) {
    if (literalBudget <= 0) {
      break;
    }
    const index = match.index;
    if (index === undefined) {
      continue;
    }
    const value = Number(match[0]);
    add(replaceAt(source, index, match[0].length, String(value + 1)));
    add(replaceAt(source, index, match[0].length, String(value + 2)));
    if (value > 0) {
      add(replaceAt(source, index, match[0].length, String(value - 1)));
    }
    if (value > 1) {
      add(replaceAt(source, index, match[0].length, String(value - 2)));
    }
    literalBudget -= 1;
  }

  const lines = source.split("\n");
  const isStructuralComment = (line: string): boolean =>
    line.trim().startsWith("#") || line.trim().startsWith("//");

  let deleteBudget = 12;
  for (let index = 0; index < lines.length && deleteBudget > 0; index += 1) {
    const line = lines[index];
    if (line === undefined || line.trim().length === 0) {
      continue;
    }
    add(lines.filter((_, position) => position !== index).join("\n"));
    deleteBudget -= 1;
  }

  let swapBudget = 12;
  for (let index = 0; index < lines.length - 1 && swapBudget > 0; index += 1) {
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
    swapBudget -= 1;
  }

  let skipSwapBudget = 8;
  for (let index = 0; index < lines.length - 2 && skipSwapBudget > 0; index += 1) {
    const current = lines[index];
    const later = lines[index + 2];
    if (
      current === undefined ||
      later === undefined ||
      current.trim().length === 0 ||
      later.trim().length === 0
    ) {
      continue;
    }
    const swapped = [...lines];
    swapped[index] = later;
    swapped[index + 2] = current;
    add(swapped.join("\n"));
    skipSwapBudget -= 1;
  }

  let duplicateBudget = 8;
  for (let index = 0; index < lines.length && duplicateBudget > 0; index += 1) {
    const line = lines[index];
    if (line === undefined || line.trim().length === 0 || isStructuralComment(line)) {
      continue;
    }
    add([...lines.slice(0, index + 1), line, ...lines.slice(index + 1)].join("\n"));
    duplicateBudget -= 1;
  }

  return [...out].slice(0, MUTANTS_PER_PROGRAM);
}

function describeMutant(source: string): string {
  return JSON.stringify(source.length > 400 ? `${source.slice(0, 400)}...` : source);
}

/**
 * The semantic result a mutant must reproduce. For arrays that is the array
 * itself (bookkeeping such as low/high/sorted is not part of correctness); for
 * structural packs the whole world is the result.
 */
function semanticResult(pack: Pack, run: Run): string {
  if (pack.template === "ArrayRow") {
    const field = findNumberArrayField(run.final_state);
    if (field !== undefined) {
      return canonicalJson(field.value);
    }
  }
  if (pack.template === "Transactions") {
    const transactions = Array.isArray(run.final_state["transactions"])
      ? run.final_state["transactions"].map((entry) => {
          if (entry === null || typeof entry !== "object") {
            return entry;
          }
          const record = entry as Record<string, unknown>;
          return { id: record["id"], status: record["status"] };
        })
      : run.final_state["transactions"];
    return canonicalJson({
      variables: run.final_state["variables"],
      transactions,
      conflicts: run.final_state["conflicts"],
    });
  }
  return canonicalJson(run.final_state);
}

type SweepResult = {
  detected: number;
  survivors: string[];
};

function sweepProgram(pack: Pack, program: ProgramEntry): SweepResult {
  const references: Run[] = [];
  const referenceCanonical: string[] = [];
  for (let seed = 0; seed < SEEDS; seed += 1) {
    const run = runOrUndefined(pack, program, program.source, seed);
    expect(run, `${program.id} reference run threw on seed ${String(seed)}`).toBeDefined();
    if (run === undefined) {
      continue;
    }
    expect(run.status, `${program.id} reference on seed ${String(seed)}`).toBe(
      "completed",
    );
    references.push(run);
    referenceCanonical.push(semanticResult(pack, run));
  }

  const mutants = mutationsOf(program.source);
  expect(
    mutants.length,
    `${program.id} produced only ${String(mutants.length)} mutations`,
  ).toBeGreaterThanOrEqual(MUTANTS_PER_PROGRAM);

  let detected = 0;
  const survivors: string[] = [];

  for (const mutant of mutants) {
    let rejected = false;
    let differs = false;

    for (let seed = 0; seed < SEEDS; seed += 1) {
      const input = pack.generateInput(seed);
      const run = runOrUndefined(pack, program, mutant, seed);
      if (run === undefined || run.status !== "completed") {
        rejected = true;
        break;
      }
      if (!oracleOk(pack.oracle(input, run))) {
        rejected = true;
        break;
      }
      if (semanticResult(pack, run) !== referenceCanonical[seed]) {
        differs = true;
      }
    }

    if (rejected) {
      detected += 1;
      continue;
    }
    if (differs) {
      throw new Error(
        `oracle escape: ${program.id} mutant accepted but differs from the reference on seed inputs\n${describeMutant(mutant)}`,
      );
    }
    survivors.push(mutant);
  }

  if (survivors.length > 0) {
    // Survivors are mutations that genuinely behave identically; report them
    // rather than failing. They are listed in the test output for review.
    console.warn(
      `${pack.id}/${program.id}: ${String(survivors.length)} equivalent mutant(s) survived:\n${survivors
        .map((source) => `  ${describeMutant(source)}`)
        .join("\n")}`,
    );
  }

  expect(references.length).toBe(SEEDS);
  return { detected, survivors };
}

for (const pack of PACKS) {
  describe(`mutation sweep: ${pack.id}`, () => {
    for (const program of pack.programs) {
      it(`${program.id}: 30 mutants are rejected or equivalent on 200 inputs`, () => {
        const result = sweepProgram(pack, program);
        expect(result.detected + result.survivors.length).toBe(MUTANTS_PER_PROGRAM);
        expect(result.detected).toBeGreaterThan(0);
      }, 120_000);
    }
  });
}
