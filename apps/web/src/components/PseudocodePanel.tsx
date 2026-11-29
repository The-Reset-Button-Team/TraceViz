import { ALGORITHM_REGISTRY } from "@traceviz/algos";
import type { TraceEvent } from "@traceviz/core";
import { t } from "../i18n/en";
import { useLabStore } from "../store/useLabStore";

function highlightedEvent(
  mode: "watch" | "predict" | "simulate" | "bug-hunt",
  cursor: number,
  events: readonly TraceEvent[],
  predictionExpected: TraceEvent | undefined,
  bugHuntTrace: readonly TraceEvent[] | undefined,
): TraceEvent | undefined {
  if (mode === "bug-hunt") {
    return bugHuntTrace?.[cursor] ?? events[cursor];
  }
  if (mode === "predict") {
    return predictionExpected ?? (cursor > 0 ? events[cursor - 1] : undefined);
  }
  return cursor > 0 ? events[cursor - 1] : undefined;
}

export function PseudocodePanel(): JSX.Element {
  const algorithmId = useLabStore((state) => state.algorithmId);
  const trace = useLabStore((state) => state.trace);
  const mode = useLabStore((state) => state.mode);
  const cursor = useLabStore((state) => state.cursor);
  const prediction = useLabStore((state) => state.prediction);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const algorithm = ALGORITHM_REGISTRY[algorithmId];

  const event = highlightedEvent(
    mode,
    cursor,
    trace?.events ?? [],
    prediction?.expected,
    bugHunt?.trace.events,
  );

  return (
    <section
      aria-label={t.pseudocode}
      className="h-full p-4"
    >
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
        {t.pseudocode}
      </h2>
      <ol className="space-y-0.5 font-mono text-xs leading-5">
        {algorithm.pseudocode.map((line, index) => {
          const lineNumber = index + 1;
          const active = event?.line === lineNumber;
          return (
            <li
              key={String(lineNumber)}
              aria-current={active ? "step" : undefined}
              className={`flex gap-3 border-l-2 px-2 ${
                active
                  ? "border-vermilion bg-paper-raised text-ink"
                  : "border-transparent text-muted"
              }`}
            >
              <span className="w-5 shrink-0 text-right tabular-nums">
                {String(lineNumber)}
              </span>
              <code className="whitespace-pre-wrap">{line}</code>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
