/**
 * Page replacement input. Page numbers are non-negative integers; the
 * reference string is the sequence the program walks.
 */

import type { Schema } from "../types";
import type { Input } from "../../vta/types";
import {
  asInteger,
  asRecord,
  makeRandom,
  randomInt,
} from "../util";

export const PAGE_FRAME_LIMIT = 6;
export const PAGE_REFERENCE_LIMIT = 24;
export const PAGE_VALUE_LIMIT = 99;

export type PagingInput = {
  frames: number;
  references: number[];
};

export function pagingInput(value: Input): PagingInput {
  const record = asRecord(value, "page_replacement input");
  const frames = asInteger(record["frames"], "frames");
  if (frames < 1 || frames > PAGE_FRAME_LIMIT) {
    throw new Error(
      `frames must be between 1 and ${String(PAGE_FRAME_LIMIT)}`,
    );
  }
  const raw = record["references"];
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("references must be a non-empty array");
  }
  if (raw.length > PAGE_REFERENCE_LIMIT) {
    throw new Error(
      `references must contain at most ${String(PAGE_REFERENCE_LIMIT)} entries`,
    );
  }
  const references = raw.map((entry, index) =>
    asInteger(entry, `references[${index}]`),
  );
  for (let index = 0; index < references.length; index += 1) {
    const page = references[index] as number;
    if (page < 0 || page > PAGE_VALUE_LIMIT) {
      throw new Error(
        `references[${index}] must be between 0 and ${String(PAGE_VALUE_LIMIT)}`,
      );
    }
  }
  return { frames, references };
}

export const pagingInputSchema: Schema<Input> = {
  parse(value: unknown): Input {
    const parsed = pagingInput(asRecord(value, "page_replacement input"));
    return { frames: parsed.frames, references: [...parsed.references] };
  },
};

export function generatePagingInput(seed: number): Input {
  const random = makeRandom(seed * 53 + 11);
  const frames = randomInt(random, 2, 4);
  const length = randomInt(random, 8, 14);
  const pageSpace = randomInt(random, 3, 5);
  const references = Array.from({ length }, () =>
    randomInt(random, 0, pageSpace - 1),
  );
  return { frames, references };
}
