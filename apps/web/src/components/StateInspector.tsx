import type { TraceEvent, TraceState } from "@traceviz/core";
import { t } from "../i18n/en";
import { describeEvent, formatState } from "../lib/describe";
import { useLabStore } from "../store/useLabStore";

export function StateInspector(): JSX.Element {
  const mode = useLabStore((state) => state.mode);
  const cursor = useLabStore((state) => state.cursor);
  const trace = useLabStore((state) => state.trace);
  const validated = useLabStore((state) => state.validated);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const prediction = useLabStore((state) => state.prediction);
  const error = useLabStore((state) => state.error);

  let before: TraceState | undefined;
  let after: TraceState | undefined;
  let event: TraceEvent | undefined;

  if (mode === "bug-hunt") {
    if (bugHunt !== null) {
      const index = Math.min(
        cursor,
        Math.max(0, bugHunt.frames.length - 1),
      );
      before = bugHunt.frames[index];
      after =
        cursor < bugHunt.targetSeq
          ? bugHunt.frames[cursor + 1]
          : undefined;
      event = bugHunt.trace.events[cursor];
    }
  } else if (validated !== null) {
    if (mode === "predict") {
      before = validated.frames[cursor];
      after =
        prediction === null
          ? undefined
          : validated.frames[cursor + 1];
      event = prediction?.expected;
    } else if (mode === "simulate") {
      before = validated.frames[cursor];
      after = undefined;
      event = undefined;
    } else {
      before = cursor > 0 ? validated.frames[cursor - 1] : undefined;
      after = validated.frames[cursor];
      event = cursor > 0 ? trace?.events[cursor - 1] : undefined;
    }
  }

  return (
    <section aria-label={t.stateInspector} className="h-full p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
        {t.stateInspector}
      </h2>

      {error !== null ? (
        <p className="mb-3 border-l-2 border-vermilion pl-2 text-xs text-vermilion">
          {error}
        </p>
      ) : null}

      <div className="mb-3" aria-live="polite">
        <p className="text-xs text-muted">{t.event}</p>
        <p className="text-sm">
          {event === undefined
            ? mode === "simulate"
              ? t.simulatePrompt
              : t.start
            : describeEvent(event)}
        </p>
        {event === undefined ? null : (
          <p className="text-xs text-muted">
            {t.line} {String(event.line)}
          </p>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="mb-1 text-xs font-semibold text-muted">
            {t.before}
          </h3>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap border border-line p-2 font-mono text-xs">
            {formatState(before)}
          </pre>
        </div>
        <div>
          <h3 className="mb-1 text-xs font-semibold text-muted">
            {t.after}
          </h3>
          {mode === "predict" && prediction === null ? (
            <p className="border border-line p-2 text-xs text-muted">
              {t.hiddenUntilPrediction}
            </p>
          ) : mode === "simulate" ? (
            <p className="border border-line p-2 text-xs text-muted">
              {t.makeMove}
            </p>
          ) : (
            <pre className="max-h-56 overflow-auto whitespace-pre-wrap border border-line p-2 font-mono text-xs">
              {formatState(after)}
            </pre>
          )}
        </div>
      </div>
    </section>
  );
}
