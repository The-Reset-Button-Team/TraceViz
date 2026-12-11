import type { TraceEvent } from "../vta/types";
import { bindProgramNote, programNoteFor, type ProgramNotes } from "./notes";
import { narrateTemplate } from "./templates";

/**
 * One plain sentence for a trace event.
 *
 * A valid note for the event's source line wins; otherwise the per-type
 * template is filled from the payload. No state is computed here.
 */
export function narrate(event: TraceEvent, programNotes: ProgramNotes = {}): string {
  const note = programNoteFor(programNotes, event.source_ref?.line);
  if (note !== undefined) {
    const bound = bindProgramNote(note, event.payload);
    if (bound !== null) return bound;
  }
  return narrateTemplate(event);
}
