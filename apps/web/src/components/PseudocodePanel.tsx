import { ALGORITHM_REGISTRY } from "@traceviz/algos";
import type { TraceEvent } from "@traceviz/core";
import { motion } from "motion/react";
import { t } from "../i18n/en";
import { cn } from "../lib/cn";
import { transitionFor, useSafeReducedMotion } from "../lib/motion";
import { useLabStore } from "../store/useLabStore";
import { CardSpotlight } from "./ui/card-spotlight";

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
  const setCursor = useLabStore((state) => state.setCursor);
  const reduced = useSafeReducedMotion();
  const algorithm = ALGORITHM_REGISTRY[algorithmId];

  const event = highlightedEvent(
    mode,
    cursor,
    trace?.events ?? [],
    prediction?.expected,
    bugHunt?.trace.events,
  );

  const jumpToLine = (lineNumber: number): void => {
    if (trace === null || mode !== "watch") return;
    const match = trace.events.find((e) => e.line === lineNumber);
    if (match !== undefined) {
      setCursor(match.seq + 1);
    }
  };

  return (
    <section aria-label={t.pseudocode} className="h-full p-4">
      <CardSpotlight className="p-3">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t.pseudocode}
          </h2>
          {event !== undefined ? (
            <span className="font-mono text-[11px] tabular-nums text-vermilion">
              {t.line} {String(event.line)}
            </span>
          ) : null}
        </div>
        <ol className="space-y-0.5 font-mono text-xs leading-5">
          {algorithm.pseudocode.map((line, index) => {
            const lineNumber = index + 1;
            const active = event?.line === lineNumber;
            const hasStep =
              mode === "watch" &&
              trace !== null &&
              trace.events.some((e) => e.line === lineNumber);

            return (
              <li
                key={String(lineNumber)}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "group relative flex items-start gap-2.5 rounded-[var(--radius-control)] border-l-2 px-2 py-0.5 transition-colors",
                  active
                    ? "border-vermilion text-ink"
                    : event !== undefined
                      ? "border-transparent text-muted/80 hover:text-ink"
                      : "border-transparent text-muted hover:text-ink",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="pseudocode-active-line"
                    transition={transitionFor(reduced, 0.14)}
                    aria-hidden="true"
                    className="absolute inset-0 -z-0 rounded-[var(--radius-control)] bg-paper-raised"
                  />
                ) : null}
                <span className="relative z-10 w-5 shrink-0 select-none border-r border-line pr-1.5 text-right tabular-nums text-muted">
                  {String(lineNumber)}
                </span>
                <code className="relative z-10 flex-1 whitespace-pre-wrap">
                  {line}
                </code>
                {hasStep ? (
                  <button
                    type="button"
                    onClick={() => jumpToLine(lineNumber)}
                    title={`Jump to first step on line ${String(lineNumber)}`}
                    className="relative z-10 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 text-[10px] text-vermilion underline"
                  >
                    go
                  </button>
                ) : null}
              </li>
            );
          })}
        </ol>
      </CardSpotlight>
    </section>
  );
}
