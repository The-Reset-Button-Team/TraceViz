import type { ReactElement } from "react";
import { narrate } from "../narration";
import {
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
    sentence = narrate(current.event, narrationNotes(session));
  }

  return (
    <div
      className="narration"
      aria-live="polite"
      aria-atomic="true"
      data-lane={current?.lane ?? "challenger"}
    >
      <span className="narration-step">Step {cursor}</span>
      <p className="narration-text" data-muted={muted}>
        {sentence}
      </p>
    </div>
  );
}
