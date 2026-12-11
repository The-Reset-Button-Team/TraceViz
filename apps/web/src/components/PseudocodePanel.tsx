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
      <CardSpotlight className="flex h-full flex-col p-4">
        <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            {t.pseudocode}
          </h2>
          {event !== undefined ? (
            <span className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-vermilion">
              {t.line} {String(event.line)}
            </span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <ol className="min-w-max space-y-0.5 font-mono text-[13px] leading-6">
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
                    "group relative flex items-center gap-3 rounded-[6px] border-l-[3px] px-2.5 py-0.5",
                    active
                      ? "border-vermilion font-medium text-ink"
                      : "border-transparent text-muted hover:text-ink",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="pseudocode-active-line"
                      transition={transitionFor(reduced, 0.14)}
                      aria-hidden="true"
                      className="absolute inset-0 -z-0 rounded-[6px] bg-[var(--surface-2)]"
                    />
                  ) : null}
                  <span className="relative z-10 w-5 shrink-0 select-none text-right text-xs tabular-nums text-muted">
                    {String(lineNumber)}
                  </span>
                  <code className="relative z-10 flex-1 whitespace-pre">
                    {line}
                  </code>
                  {hasStep ? (
                    <button
                      type="button"
                      onClick={() => jumpToLine(lineNumber)}
                      title={`Jump to first step on line ${String(lineNumber)}`}
                      className="relative z-10 ml-2 rounded px-1 text-[11px] text-vermilion opacity-0 underline group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      go
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      </CardSpotlight>
    </section>
  );
}
