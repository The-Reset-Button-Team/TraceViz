/**
 * Content-addressed segment keys (P1).
 *
 * A key is the SHA-256 of the canonical segment descriptor. It deliberately
 * excludes run id and parent, so equal prefixes are shared across runs and
 * forks: the same state-before + events + renderer inputs always produce the
 * same key. Adding a field is a key-breaking change; append new inputs only
 * with a version bump of the schema/renderer/layout/recipes field that
 * matters.
 */

import { canonicalHashSync } from "../vta/canonical";
import type { SegmentKeyInput } from "./types";

/**
 * Canonical SHA-256 for one segment. The input fields are the documented key
 * fields from docs/CINEMA.md: schema, renderer, template, theme, layout,
 * recipes, fps, size, stateBefore and events.
 */
export function segmentKey(input: SegmentKeyInput): string {
  return canonicalHashSync(input);
}

/**
 * Key for the same segment descriptor rendered under a different runtime.
 * Useful in tests and migrations to prove which inputs changed the key.
 */
export function segmentKeyWith(
  input: SegmentKeyInput,
  overrides: Partial<SegmentKeyInput>,
): string {
  return segmentKey({ ...input, ...overrides });
}
