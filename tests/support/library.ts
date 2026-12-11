/** Test-facing contract for src/library/search.ts (spec section 12). */
import * as libraryNamespace from "../../src/library/search";
import { pickFunction } from "./resolve";

export type MatchRecord = Record<string, unknown>;
export type SearchSingle = (query: string) => MatchRecord;
export type SearchAll = (query: string) => readonly MatchRecord[];

/** Best result: one of `program`, `pack` or `none`. */
export const search = pickFunction<SearchSingle>(libraryNamespace, ["search"]);

/** All ranked matches; useful for "does the library find X" assertions. */
export const searchAll = pickFunction<SearchAll>(libraryNamespace, [
  "searchAll",
  "matches",
]);
