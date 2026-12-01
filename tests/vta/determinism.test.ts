/**
 * Determinism and canonical hashing (agent item 2, docs/vta-spec.md section 8).
 * Same program + input + overrides => identical events, run id and hash.
 */
import { describe, expect, it } from "vitest";
import type { Pack } from "../../src/packs/types";
import { makeArrayInput } from "../support/input-shaping";
import { runProgram } from "../support/lang";
import { PACKS, getPack } from "../support/packs";
import { canonicalJson, hashOf, runIdOf } from "../support/vta";

const BUBBLE_SOURCE = [
  "for end from n-1 down to 1 do",
  "  for i from 0 to end-1 do",
  "    if compare(i, i+1) > 0 then",
  "      swap(i, i+1)",
  "    end",
  "  end",
  "end",
].join("\n");

function arraysPack(): Pack | undefined {
  return getPack("arrays") ?? PACKS.find((pack) => pack.template === "ArrayRow");
}

describe("canonical JSON", () => {
  it("sorts keys and emits no whitespace", () => {
    const canonical = canonicalJson({ b: 1, a: { d: 4, c: 3 } });
    expect(canonical).toBe('{"a":{"c":3,"d":4},"b":1}');
    expect(canonical).not.toMatch(/\s/);
  });

  it("is insensitive to object key insertion order", () => {
    expect(canonicalJson({ second: 2, first: 1 })).toBe(
      canonicalJson({ first: 1, second: 2 }),
    );
  });
});

describe("determinism", () => {
  const pack = arraysPack();

  it("the arrays pack is registered", () => {
    expect(pack).toBeDefined();
  });

  it("produces identical events, final state and hash for the same run", async () => {
    if (pack === undefined) {
      return;
    }
    const input = makeArrayInput(pack, [5, 1, 4, 2, 3]);
    expect(input).toBeDefined();
    if (input === undefined) {
      return;
    }
    const first = runProgram(BUBBLE_SOURCE, input, {
      algo: "bubble_sort",
      pack,
    });
    const second = runProgram(BUBBLE_SOURCE, input, {
      algo: "bubble_sort",
      pack,
    });
    expect(second.events).toEqual(first.events);
    expect(second.final_state).toEqual(first.final_state);
    expect(canonicalJson(second.events)).toBe(canonicalJson(first.events));
    expect(await hashOf(second.events)).toBe(await hashOf(first.events));
    expect(await runIdOf(BUBBLE_SOURCE, input, [])).toBe(
      await runIdOf(BUBBLE_SOURCE, input, []),
    );
    if (first.id.length > 0) {
      expect(second.id).toBe(first.id);
    }
  });

  it("produces identical events for the same decision override", async () => {
    if (pack === undefined) {
      return;
    }
    const input = makeArrayInput(pack, [3, 2, 1]);
    expect(input).toBeDefined();
    if (input === undefined) {
      return;
    }
    const options = {
      overrides: [{ kind: "decision" as const, atBuiltinCall: 0, returnValue: 1 }],
    };
    const first = runProgram(BUBBLE_SOURCE, input, {
      ...options,
      algo: "bubble_sort",
      pack,
    });
    const second = runProgram(BUBBLE_SOURCE, input, {
      ...options,
      algo: "bubble_sort",
      pack,
    });
    expect(second.events).toEqual(first.events);
    expect(canonicalJson(second.events)).toBe(canonicalJson(first.events));
    expect(await runIdOf(BUBBLE_SOURCE, input, options.overrides)).toBe(
      await runIdOf(BUBBLE_SOURCE, input, options.overrides),
    );
  });

  it("different inputs produce different event hashes", async () => {
    if (pack === undefined) {
      return;
    }
    const firstInput = makeArrayInput(pack, [2, 1]);
    const secondInput = makeArrayInput(pack, [3, 1, 2]);
    expect(firstInput).toBeDefined();
    expect(secondInput).toBeDefined();
    if (firstInput === undefined || secondInput === undefined) {
      return;
    }
    const first = runProgram(BUBBLE_SOURCE, firstInput, {
      algo: "bubble_sort",
      pack,
    });
    const second = runProgram(BUBBLE_SOURCE, secondInput, {
      algo: "bubble_sort",
      pack,
    });
    expect(await hashOf(second.events)).not.toBe(await hashOf(first.events));
    expect(await runIdOf(BUBBLE_SOURCE, secondInput, [])).not.toBe(
      await runIdOf(BUBBLE_SOURCE, firstInput, []),
    );
    if (first.id.length > 0 && second.id.length > 0) {
      expect(second.id).not.toBe(first.id);
    }
  });
});
