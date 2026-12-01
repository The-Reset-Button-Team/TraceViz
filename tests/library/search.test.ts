/**
 * Library search contract (agent item 9, spec section 12):
 * offline fuzzy search over program/pack titles, aliases and tags.
 */
import { describe, expect, it } from "vitest";
import type { Pack, ProgramEntry } from "../../src/packs/types";
import { search } from "../support/library";
import { PACKS } from "../support/packs";

function packByTemplate(template: Pack["template"]): Pack | undefined {
  return PACKS.find((pack) => pack.template === template);
}

function firstProgram(pack: Pack | undefined, pattern: RegExp): ProgramEntry | undefined {
  return pack?.programs.find((entry) =>
    pattern.test([entry.id, entry.title, ...entry.aliases, ...entry.tags].join(" ")),
  );
}

function identifies(entry: ProgramEntry, result: unknown): boolean {
  const text = JSON.stringify(result).toLowerCase();
  return (
    text.includes(entry.id.toLowerCase()) ||
    text.includes(entry.title.toLowerCase())
  );
}

function assertFinds(entry: ProgramEntry, query: string): void {
  const results = search(query);
  expect(Array.isArray(results), `search(${JSON.stringify(query)}) must return an array`).toBe(true);
  const match = results.find((result) => identifies(entry, result));
  expect(
    match,
    `search(${JSON.stringify(query)}) did not find ${entry.title} (${entry.id})`,
  ).toBeDefined();
  if (match !== undefined && "kind" in match) {
    expect(match["kind"], `${entry.id} match kind`).toBe("program");
  }
}

function typoOf(text: string): string {
  const index = Math.floor(text.length / 2);
  return text.slice(0, index) + text.slice(index + 1);
}

describe("library search", () => {
  const arrays = packByTemplate("ArrayRow");
  const bubble = firstProgram(arrays, /bubble/);
  const linked = packByTemplate("LinkedList");
  const reverse = firstProgram(linked, /reverse/);

  it("finds a program by exact title", () => {
    if (bubble === undefined) {
      throw new Error("arrays pack must ship a bubble-sort program");
    }
    assertFinds(bubble, bubble.title);
  });

  it("finds a program by alias", () => {
    if (bubble === undefined || bubble.aliases.length === 0) {
      throw new Error("bubble-sort program must declare an alias");
    }
    const alias = bubble.aliases[0];
    expect(alias).toBeDefined();
    if (alias !== undefined) {
      assertFinds(bubble, alias);
    }
  });

  it("finds a program by tag", () => {
    if (bubble === undefined || bubble.tags.length === 0) {
      throw new Error("bubble-sort program must declare a tag");
    }
    const tag = bubble.tags[0];
    expect(tag).toBeDefined();
    if (tag !== undefined) {
      assertFinds(bubble, tag);
    }
  });

  it("finds a program despite a one-character typo", () => {
    if (bubble === undefined) {
      throw new Error("arrays pack must ship a bubble-sort program");
    }
    if (bubble.title.length < 6) {
      throw new Error("bubble-sort title is too short for a meaningful typo test");
    }
    assertFinds(bubble, typoOf(bubble.title));
  });

  it("is case-insensitive", () => {
    if (bubble === undefined) {
      throw new Error("arrays pack must ship a bubble-sort program");
    }
    assertFinds(bubble, bubble.title.toUpperCase());
  });

  it("finds the linked-list reverse program from a natural phrase", () => {
    if (reverse === undefined) {
      throw new Error("linked_list pack must ship a reverse program");
    }
    assertFinds(reverse, "reverse a linked list");
  });

  it("returns no program for gibberish", () => {
    const results = search("qzxqzxvbn");
    const programMatches = results.filter(
      (match) => !("kind" in match) || match["kind"] === "program",
    );
    expect(programMatches).toHaveLength(0);
  });

  it("returns matches for every registered pack title", () => {
    for (const pack of PACKS) {
      const results = search(pack.title);
      expect(
        results.length,
        `search(${JSON.stringify(pack.title)}) returned nothing`,
      ).toBeGreaterThan(0);
      const text = JSON.stringify(results).toLowerCase();
      expect(
        text.includes(pack.id.toLowerCase()) ||
          text.includes(pack.title.toLowerCase()) ||
          pack.programs.some((program) => identifies(program, results)),
        `search(${JSON.stringify(pack.title)}) did not identify the pack`,
      ).toBe(true);
    }
  });
});
