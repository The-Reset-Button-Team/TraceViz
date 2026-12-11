/**
 * Pack contract (agent item 9, spec sections 10-12):
 * every shipped program is accepted by its pack oracle on 200 seeded inputs,
 * generateInput respects the documented limits, and notes carry no digits.
 */
import { describe, expect, it } from "vitest";
import type { Pack } from "../../src/packs/types";
import type { Input } from "../../src/vta/types";
import { isNumberArray } from "../support/introspection";
import { runProgram } from "../support/lang";
import { PACKS, allPackBuiltins, getPack } from "../support/packs";
import { oracleOk } from "../support/resolve";
import { canonicalJson } from "../support/vta";

const SEEDS = 200;
const ARRAY_LIMIT = 32;
const GRAPH_NODE_LIMIT = 24;
const GRAPH_EDGE_LIMIT = 80;

describe("pack registry", () => {
  it("registers the MVP and systems templates", () => {
    const templates = new Set(PACKS.map((pack) => pack.template));
    for (const template of [
      "ArrayRow",
      "LinkedList",
      "StackQueue",
      "Graph",
      "Scheduler",
      "Paging",
      "BTree",
      "Transactions",
    ]) {
      expect(templates, `missing pack template ${template}`).toContain(template);
    }
  });

  it("getPack returns each registered pack", () => {
    for (const pack of PACKS) {
      expect(getPack(pack.id)).toBe(pack);
    }
    expect(getPack("not-a-pack")).toBeUndefined();
  });

  it("declares builtins with a name, arity and registered event type", () => {
    const builtins = allPackBuiltins();
    expect(builtins.length).toBeGreaterThan(0);
    for (const builtin of builtins) {
      const record = builtin as Record<string, unknown>;
      expect(record["name"], JSON.stringify(builtin)).toBeTypeOf("string");
      expect(record["arity"], JSON.stringify(builtin)).toBeTypeOf("number");
      expect(Number(record["arity"])).toBeGreaterThanOrEqual(0);
      expect(
        record["eventType"] === null ||
          typeof record["eventType"] === "string",
        JSON.stringify(builtin),
      ).toBe(true);
      expect(record["compute"], JSON.stringify(builtin)).toBeTypeOf("function");
    }
  });

  it("every pack declares initState, generateInput, an oracle and programs", () => {
    for (const pack of PACKS) {
      expect(pack.initState).toBeTypeOf("function");
      expect(pack.generateInput).toBeTypeOf("function");
      expect(pack.oracle).toBeTypeOf("function");
      expect(pack.programs.length).toBeGreaterThan(0);
      expect(pack.builtins.length).toBeGreaterThan(0);
      expect(pack.inputSchema.parse).toBeTypeOf("function");
    }
  });
});

for (const pack of PACKS) {
  describe(`pack ${pack.id}`, () => {
    it("generateInput is deterministic and respects limits on 200 seeds", () => {
      for (let seed = 0; seed < SEEDS; seed += 1) {
        const input = pack.generateInput(seed);
        const again = pack.generateInput(seed);
        expect(again, `seed ${String(seed)}`).toEqual(input);
        expect(() => pack.inputSchema.parse(input), `seed ${String(seed)}`).not.toThrow();
        assertInputLimits(pack, input, seed);
        const state = pack.initState(input);
        expect(() => JSON.stringify(state), `seed ${String(seed)}`).not.toThrow();
      }
    }, 60_000);

    it("every program carries digit-free notes", () => {
      for (const program of pack.programs) {
        for (const [line, note] of Object.entries(program.notes)) {
          expect(Number.isInteger(Number(line)), `${program.id} note key ${line}`).toBe(true);
          expect(note, `${program.id} line ${line} note`).not.toMatch(/\d/);
          expect(note.length).toBeGreaterThan(0);
        }
      }
    });

    for (const program of pack.programs) {
      it(`${program.id} passes the pack oracle on 200 seeded inputs`, () => {
        for (let seed = 0; seed < SEEDS; seed += 1) {
          const input = pack.generateInput(seed);
          const run = runProgram(program.source, input, {
            algo: program.id,
            pack,
          });
          const context = `${program.id} seed=${String(seed)} input=${JSON.stringify(input)}`;
          expect(run.status, context).toBe("completed");
          expect(run.events.length, context).toBeLessThanOrEqual(5_000);
          expect(
            oracleOk(pack.oracle(input, run)),
            `${context} oracle rejected a shipped reference program`,
          ).toBe(true);
        }
      }, 120_000);
    }

    for (const program of pack.programs) {
      it(`${program.id} is deterministic on seed 0`, () => {
        const input = pack.generateInput(0);
        const run = runProgram(program.source, input, {
          algo: program.id,
          pack,
        });
        expect(run.status, `${program.id} seed 0`).toBe("completed");
        // The pack oracle is independent of state; canonical stability across
        // two identical runs guards determinism of the shipped program.
        const again = runProgram(program.source, input, {
          algo: program.id,
          pack,
        });
        expect(canonicalJson(again.final_state)).toBe(
          canonicalJson(run.final_state),
        );
      });
    }
  });
}

function assertInputLimits(pack: Pack, input: Input, seed: number): void {
  for (const [path, values] of walkArrays(input)) {
    const context = `${pack.id} seed=${String(seed)} path=${path}`;
    if (pack.template === "Graph") {
      if (/(^|\.)nodes$/.test(path)) {
        expect(values.length, `${context} graph node limit`).toBeLessThanOrEqual(
          GRAPH_NODE_LIMIT,
        );
      } else if (/(^|\.)edges$/.test(path)) {
        expect(values.length, `${context} graph edge limit`).toBeLessThanOrEqual(
          GRAPH_EDGE_LIMIT,
        );
      }
    } else if (pack.template === "ArrayRow") {
      if (isNumberArray(values)) {
        expect(values.length, `${context} array limit`).toBeLessThanOrEqual(
          ARRAY_LIMIT,
        );
      }
    } else if (/(^|\.)(nodes|ops|values)$/.test(path)) {
      expect(values.length, `${context} node limit`).toBeLessThanOrEqual(
        ARRAY_LIMIT,
      );
    }
  }
}

function walkArrays(value: unknown): Array<[string, unknown[]]> {
  const found: Array<[string, unknown[]]> = [];
  const walk = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      found.push([path, node]);
      node.forEach((item, index) => walk(item, `${path}[${String(index)}]`));
      return;
    }
    if (node !== null && typeof node === "object") {
      for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
        walk(child, path === "" ? key : `${path}.${key}`);
      }
    }
  };
  walk(value, "");
  return found;
}
