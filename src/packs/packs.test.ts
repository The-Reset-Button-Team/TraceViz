import { describe, expect, it } from "vitest";
import {
  PACKS,
  PACKS_BY_ID,
  SOON_PACKS,
  allPackBuiltins,
  allPackSummaries,
  getPack,
} from "./registry";

const READY_IDS = [
  "arrays",
  "linked_list",
  "stack_queue",
  "graph",
  "os_scheduling",
  "page_replacement",
  "btree",
  "concurrency",
];
const SOON_IDS = ["trees"];

describe("pack registry", () => {
  it("registers the ready packs", () => {
    expect(PACKS.map((pack) => pack.id)).toEqual(READY_IDS);
    expect(Object.keys(PACKS_BY_ID).sort()).toEqual([...READY_IDS].sort());
  });

  it("resolves packs by id", () => {
    expect(getPack("arrays")?.title).toBe("Arrays");
    expect(getPack("missing")).toBeUndefined();
  });

  it("registers soon summaries without fake programs", () => {
    expect(SOON_PACKS.map((summary) => summary.id)).toEqual(SOON_IDS);
    for (const summary of SOON_PACKS) {
      expect(summary.status).toBe("soon");
      expect(getPack(summary.id)).toBeUndefined();
    }
  });

  it("lists ready and soon summaries for the welcome page", () => {
    const summaries = allPackSummaries();
    expect(summaries.filter((summary) => summary.status === "ready")).toHaveLength(
      READY_IDS.length,
    );
    expect(summaries.filter((summary) => summary.status === "soon")).toHaveLength(
      SOON_IDS.length,
    );
  });

  it("exposes every builtin through allPackBuiltins", () => {
    const names = allPackBuiltins().map((builtin) => builtin.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "compare",
        "swap",
        "probe",
        "newNode",
        "next",
        "setNext",
        "setHead",
        "head",
        "push",
        "pop",
        "enqueue",
        "dequeue",
        "neighbors",
        "visit",
        "discover",
      ]),
    );
  });

  it("produces valid deterministic inputs", () => {
    for (const pack of PACKS) {
      for (let seed = 0; seed < 16; seed += 1) {
        const first = pack.generateInput(seed);
        const second = pack.generateInput(seed);
        expect(second).toEqual(first);
        const parsed = pack.inputSchema.parse(first);
        expect(pack.initState(parsed)).toBeTypeOf("object");
      }
    }
  });

  it("keeps program ids unique", () => {
    const ids = PACKS.flatMap((pack) =>
      pack.programs.map((program) => program.id),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("program data", () => {
  it("has readable source and notes for every program", () => {
    for (const pack of PACKS) {
      for (const program of pack.programs) {
        const lines = program.source.split("\n");
        expect(program.source.trim().length).toBeGreaterThan(0);
        expect(program.aliases.length).toBeGreaterThan(0);
        expect(program.tags.length).toBeGreaterThan(0);
        for (const [key, note] of Object.entries(program.notes)) {
          const line = Number(key);
          expect(Number.isInteger(line)).toBe(true);
          expect(line).toBeGreaterThan(0);
          expect(line).toBeLessThanOrEqual(lines.length);
          expect(note.length).toBeGreaterThan(0);
          // Lint rule: notes may not contain literal digits.
          expect(note).not.toMatch(/[0-9]/);
          for (const placeholder of note.match(/\{[^}]*\}/g) ?? []) {
            expect(placeholder).toMatch(/^\{[a-z_]+\}$/);
          }
        }
      }
    }
  });
});
