import { useEffect } from "react";
import { motion } from "motion/react";
import { t } from "../i18n/en";
import { cn } from "../lib/cn";
import { describeEvent } from "../lib/describe";
import { transitionFor, useSafeReducedMotion } from "../lib/motion";
import { useLabStore } from "../store/useLabStore";

const EVENT_LEGEND: ReadonlyArray<{ badge: string; label: string }> = [
  { badge: "cmp", label: "compare" },
  { badge: "swp", label: "swap" },
  { badge: "wrt", label: "write" },
  { badge: "vis", label: "visit" },
  { badge: "var", label: "set var" },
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
    <section
      aria-label={t.events}
      className="shrink-0 border-t border-line bg-[var(--surface-1)]"
    >
      <div className="mx-auto w-full max-w-[1600px] px-4 py-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            {t.events}
          </p>
          <p className="hidden font-mono text-[11px] text-muted md:block">
            {EVENT_LEGEND.map((item, idx) => (
              <span key={item.badge}>
                {idx > 0 ? " · " : ""}
                <span className="text-ink">{item.badge}</span> {item.label}
              </span>
            ))}
          </p>
        </div>
        <ol
          aria-label="Event steps"
          className="flex gap-1.5 overflow-x-auto border-x border-line/60 px-1 py-0.5"
        >
          {events.map((event) => {
            const active = inspectedSeq === event.seq;
            const visited = event.seq < cursor;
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
                    "relative min-h-[32px] rounded-[var(--radius-control)] border px-2.5 py-1 text-xs",
                    active
                      ? "border-ink text-paper"
                      : visited
                        ? isMutation
                          ? "border-vermilion/60 bg-[var(--surface-2)] text-ink hover:bg-[var(--surface-3)]"
                          : "border-line bg-[var(--surface-2)] text-ink hover:bg-[var(--surface-3)]"
                        : isMutation
                          ? "border-vermilion/40 bg-[var(--surface-0)] text-muted hover:bg-[var(--surface-2)] hover:text-ink"
                          : "border-line bg-[var(--surface-0)] text-muted hover:bg-[var(--surface-2)] hover:text-ink",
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
