/** Test-facing contract for src/library/search.ts (spec section 12). */
import * as libraryNamespace from "../../src/library/search";
import { pickFunction } from "./resolve";

export type MatchRecord = Record<string, unknown>;
export type Search = (query: string) => readonly MatchRecord[];

export const search = pickFunction<Search>(libraryNamespace, ["search"]);
