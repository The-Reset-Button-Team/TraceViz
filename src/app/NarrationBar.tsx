import type { ReactElement } from "react";
import { narrate, whyFor } from "../narration";
import {
  currentRun,
  eventForCursor,
  narrationNotes,
  type Session,
} from "./run-session";

export type NarrationBarProps = {
  readonly session: Session;
  readonly cursor: number;
};

export function NarrationBar(props: NarrationBarProps): ReactElement {
  const { session, cursor } = props;
  const current = eventForCursor(session, cursor);
  const run = currentRun(session);
  const nextEvent = cursor < run.events.length ? run.events[cursor] : undefined;
  const notes = narrationNotes(session);
  let sentence: string;
  let muted = false;

  if (session.parseError !== null && current === null) {
    sentence = `Line ${String(session.parseError.line)}, column ${String(
      session.parseError.column,
    )}: ${session.parseError.message}`;
    muted = true;
  } else if (current === null) {
    sentence =
      cursor === 0
        ? "The run starts with the input as given."
        : "No event at this step.";
    muted = cursor === 0;
  } else {
    sentence = narrate(current.event, notes);
  }

  const why = whyFor(current?.event, session.pack.template);

  return (
    <div
      className="narration"
      aria-live="polite"
      aria-atomic="true"
      data-lane={current?.lane ?? "challenger"}
      data-event={current?.event.type ?? "none"}
    >
      <span className="narration-step">Step {cursor}</span>
      <div className="narration-copy">
        <p className="narration-text" data-muted={muted}>
          {sentence}
        </p>
        <p className="narration-why">{why}</p>
        {nextEvent === undefined ? null : (
          <p className="narration-next">
            <span>Next</span>
            {narrate(nextEvent, notes)}
          </p>
        )}
      </div>
    </div>
  );
}
