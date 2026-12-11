import { useEffect } from "react";
import { motion } from "motion/react";
import { t } from "../i18n/en";
import { cn } from "../lib/cn";
import { describeEvent } from "../lib/describe";
import { transitionFor, useSafeReducedMotion } from "../lib/motion";
import { useLabStore } from "../store/useLabStore";

const EVENT_MARKERS: ReadonlyArray<{ type: string; badge: string }> = [
  { type: "compare", badge: "cmp" },
  { type: "swap", badge: "swp" },
  { type: "write", badge: "wrt" },
  { type: "visit_node", badge: "vis" },
  { type: "set_var", badge: "var" },
];

export function EventRail(): JSX.Element | null {
  const trace = useLabStore((state) => state.trace);
  const mode = useLabStore((state) => state.mode);
  const cursor = useLabStore((state) => state.cursor);
  const prediction = useLabStore((state) => state.prediction);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const inspectedSeq = useLabStore((state) => state.inspectedSeq);
  const inspectEvent = useLabStore((state) => state.inspectEvent);
  const reduced = useSafeReducedMotion();

  useEffect(() => {
    if (inspectedSeq === null) {
      return;
    }
    const active = document.querySelector<HTMLElement>(
      `[data-event-seq="${String(inspectedSeq)}"]`,
    );
    active?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [inspectedSeq]);

  const allEvents =
    mode === "bug-hunt" && bugHunt !== null
      ? bugHunt.trace.events
      : trace?.events ?? [];
  const limit =
    mode === "predict"
      ? prediction === null
        ? cursor
        : cursor + 1
      : mode === "simulate"
        ? cursor
        : allEvents.length;
  const events = allEvents.slice(
    0,
    Math.max(0, Math.min(limit, allEvents.length)),
  );

  if (events.length === 0) {
    return null;
  }

  return (
    <section aria-label={t.events} className="border-t border-line bg-paper">
      <div className="mx-auto w-full max-w-[1600px] px-4 py-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted">{t.events}</p>
          <div className="hidden flex-wrap items-center gap-2 text-[10px] font-mono text-muted sm:flex">
            {EVENT_MARKERS.map((m) => (
              <span
                key={m.type}
                className="rounded border border-line bg-paper-raised px-1.5 py-0.5"
              >
                {m.badge}: {m.type.replace(/_/g, " ")}
              </span>
            ))}
          </div>
        </div>
        <ol className="flex gap-1.5 overflow-x-auto pb-1">
          {events.map((event) => {
            const active = inspectedSeq === event.seq;
            const isMutation =
              event.type === "swap" ||
              event.type === "write" ||
              event.type === "visit_node";
            return (
              <li key={String(event.seq)} className="shrink-0">
                <button
                  type="button"
                  data-event-seq={event.seq}
                  aria-pressed={active}
                  title={describeEvent(event)}
                  onClick={() => inspectEvent(event.seq)}
                  className={cn(
                    "relative rounded-[var(--radius-control)] border px-2.5 py-1 text-xs transition-colors",
                    active
                      ? "border-ink text-paper"
                      : isMutation
                        ? "border-vermilion/50 bg-paper hover:bg-paper-raised"
                        : "border-line bg-paper hover:bg-paper-raised",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="event-chip-active"
                      transition={transitionFor(reduced, 0.14)}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[var(--radius-control)] bg-ink"
                    />
                  ) : null}
                  <span className="relative z-10 font-mono tabular-nums">
                    {String(event.seq + 1)}
                  </span>{" "}
                  <span className="relative z-10">
                    {event.type.replace(/_/g, " ")}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
