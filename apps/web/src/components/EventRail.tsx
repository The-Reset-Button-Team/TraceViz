import { useEffect } from "react";
import { t } from "../i18n/en";
import { describeEvent } from "../lib/describe";
import { useLabStore } from "../store/useLabStore";

export function EventRail(): JSX.Element | null {
  const trace = useLabStore((state) => state.trace);
  const mode = useLabStore((state) => state.mode);
  const cursor = useLabStore((state) => state.cursor);
  const prediction = useLabStore((state) => state.prediction);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const inspectedSeq = useLabStore((state) => state.inspectedSeq);
  const inspectEvent = useLabStore((state) => state.inspectEvent);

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
      className="border-t border-line"
    >
      <div className="mx-auto w-full max-w-[1600px] px-4 py-2">
        <p className="mb-1 text-xs font-medium text-muted">{t.events}</p>
        <ol className="flex gap-1 overflow-x-auto pb-1">
          {events.map((event) => {
            const active = inspectedSeq === event.seq;
            return (
              <li key={String(event.seq)} className="shrink-0">
                <button
                  type="button"
                  data-event-seq={event.seq}
                  aria-pressed={active}
                  title={describeEvent(event)}
                  onClick={() => inspectEvent(event.seq)}
                  className={`border px-2 py-1 text-xs ${
                    active
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-paper hover:bg-paper-raised"
                  }`}
                >
                  <span className="font-mono">
                    {String(event.seq + 1)}
                  </span>{" "}
                  {event.type.replace(/_/g, " ")}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
