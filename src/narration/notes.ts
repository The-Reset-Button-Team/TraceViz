/**
 * Per-program-line notes (docs/vta-spec.md section 11).
 *
 * A note may use {placeholders}; each placeholder is bound to a payload field.
 * Notes may not contain literal digits. A note with a literal digit, an
 * unknown placeholder or an empty result is rejected so the template is used.
 */

import { formatValue } from "./format";

/** Same shape as ProgramEntry.notes in src/packs/types.ts. */
export type ProgramNotes = Readonly<Record<number, string>>;

const PLACEHOLDER = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/**
 * True when a note contains a digit outside a {placeholder} token.
 * Digits inside a placeholder name belong to the placeholder, not the prose.
 */
export function noteHasLiteralDigit(note: string): boolean {
  return /\d/.test(note.replace(PLACEHOLDER, ""));
}

/**
 * Bind a note to payload fields. Returns null when the note must be rejected,
 * in which case the caller uses the event template.
 */
export function bindProgramNote(
  note: string,
  payload: Record<string, unknown>,
): string | null {
  const trimmed = note.trim();
  if (trimmed.length === 0) return null;
  if (noteHasLiteralDigit(trimmed)) return null;

  let missing = false;
  const bound = trimmed.replace(PLACEHOLDER, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(payload, key)) {
      missing = true;
      return match;
    }
    return formatValue(payload[key]);
  });
  if (missing) return null;

  // The narration bar is one line and one sentence.
  const singleLine = bound.replace(/\s+/g, " ").trim();
  if (singleLine.length === 0) return null;
  return /[.!?]$/.test(singleLine) ? singleLine : `${singleLine}.`;
}

export function programNoteFor(
  notes: ProgramNotes | undefined,
  line: number | undefined,
): string | undefined {
  if (notes === undefined || line === undefined) return undefined;
  return notes[line];
}
