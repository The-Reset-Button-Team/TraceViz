/**
 * Pack registry contract. Phase 0 stub; pack-author replaces the contents in
 * Phase 1. src/lang imports `allPackBuiltins()` so it never hard-codes packs.
 */
import type { BuiltinSpec, Pack } from "./types";

export const PACKS: readonly Pack[] = [];

export const PACKS_BY_ID: Readonly<Record<string, Pack>> = {};

export function getPack(id: string): Pack | undefined {
  return PACKS_BY_ID[id];
}

export function allPackBuiltins(): readonly BuiltinSpec[] {
  return PACKS.flatMap((pack) => pack.builtins);
}
