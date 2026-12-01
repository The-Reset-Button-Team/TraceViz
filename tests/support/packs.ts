/**
 * Test-facing contract for src/packs/registry.ts (docs/vta-spec.md section 10).
 * Narration and library are resolved separately so a pack-only suite does not
 * depend on lanes merged later.
 */
import type { Pack, ProgramEntry } from "../../src/packs/types";
import * as registryNamespace from "../../src/packs/registry";
import { pickFunction, pickValue } from "./resolve";

export const PACKS = pickValue<readonly Pack[]>(registryNamespace, ["PACKS"]);

export const getPack = pickFunction<(id: string) => Pack | undefined>(
  registryNamespace,
  ["getPack"],
);

export const allPackBuiltins = pickFunction<() => readonly unknown[]>(
  registryNamespace,
  ["allPackBuiltins"],
);

export function programHaystack(entry: ProgramEntry): string {
  return [entry.id, entry.title, ...entry.aliases, ...entry.tags]
    .join(" ")
    .toLowerCase();
}

export function programsMatching(
  pack: Pack,
  pattern: RegExp,
): readonly ProgramEntry[] {
  return pack.programs.filter((entry) => pattern.test(programHaystack(entry)));
}

export function findProgram(
  pack: Pack,
  pattern: RegExp,
): ProgramEntry | undefined {
  return programsMatching(pack, pattern)[0];
}
