/** Test-facing contract for src/narration/index.ts (spec section 11). */
import type { TraceEvent } from "../../src/vta/types";
import * as narrationNamespace from "../../src/narration/index";
import { pickFunction } from "./resolve";

export type Narrate = (
  event: TraceEvent,
  programNotes?: Readonly<Record<number, string>>,
) => string;

export const narrate = pickFunction<Narrate>(narrationNamespace, ["narrate"]);
