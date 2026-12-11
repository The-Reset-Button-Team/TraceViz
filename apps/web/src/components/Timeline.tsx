import { t } from "../i18n/en";
import { describeEvent } from "../lib/describe";
import { useLabStore } from "../store/useLabStore";
import { ModeSwitch } from "./ModeSwitch";

function description(): string {
  const state = useLabStore.getState();
  const trace = state.trace;
  if (trace === null) {
    return t.noVerifiedState;
  }
  if (state.mode === "bug-hunt") {
    const event =
      state.bugHunt?.trace.events[state.cursor] ?? trace.events[state.cursor];
    return event === undefined ? t.start : describeEvent(event);
  }
  if (state.mode === "predict") {
    if (state.cursor >= trace.events.length) {
      return t.complete;
    }
    return state.prediction === null
      ? t.predictPrompt
      : describeEvent(state.prediction.expected);
  }
  if (state.mode === "simulate") {
    return state.cursor >= trace.events.length
      ? t.complete
      : t.simulatePrompt;
  }
  if (state.cursor <= 0) {
    return t.start;
  }
  const event = trace.events[state.cursor - 1];
  return event === undefined ? t.start : describeEvent(event);
}

export function Timeline(): JSX.Element {
  const trace = useLabStore((state) => state.trace);
  const mode = useLabStore((state) => state.mode);
  const cursor = useLabStore((state) => state.cursor);
  const prediction = useLabStore((state) => state.prediction);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const setCursor = useLabStore((state) => state.setCursor);

  const max =
    trace === null
      ? 0
      : mode === "bug-hunt"
        ? Math.max(0, trace.events.length - 1)
        : trace.events.length;
  const clamped = Math.min(cursor, max);
  const progressPct = max > 0 ? Math.round((clamped / max) * 100) : 0;
  const label =
    mode === "bug-hunt"
      ? `${t.suspectStep} ${String(cursor)}`
      : `${t.step} ${String(cursor)} / ${String(trace?.events.length ?? 0)}`;

  return (
    <footer className="shrink-0 border-t border-line bg-[var(--surface-1)]">
      <div className="mx-auto grid w-full max-w-[1600px] gap-1.5 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <ModeSwitch />
          <div className="flex min-w-[180px] flex-1 items-center gap-2.5">
            <label
              htmlFor="timeline"
              className="shrink-0 text-xs font-medium text-muted"
            >
              {t.timeline}
            </label>
            <div className="relative flex flex-1 flex-col gap-1">
              <div
                aria-hidden="true"
                className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-3)]"
              >
                <div
                  className="h-full bg-vermilion"
                  style={{ width: `${String(progressPct)}%` }}
                />
              </div>
              <input
                id="timeline"
                type="range"
                min={0}
                max={max}
                list={max > 0 && max <= 40 ? "timeline-ticks" : undefined}
                value={clamped}
                onChange={(event) => setCursor(Number(event.target.value))}
                disabled={trace === null}
                className="w-full accent-vermilion"
                aria-label={t.timeline}
              />
              {max > 0 && max <= 40 ? (
                <datalist id="timeline-ticks">
                  {Array.from({ length: max + 1 }, (_, idx) => (
                    <option key={idx} value={idx} />
                  ))}
                </datalist>
              ) : null}
            </div>
          </div>
          <span className="shrink-0 rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-2.5 py-1 font-mono text-xs tabular-nums text-ink">
            {label}
          </span>
        </div>
        <p aria-live="polite" className="truncate text-xs text-ink">
          {description()}
          {prediction === null || mode !== "predict" ? null : (
            <span className="ml-2 text-vermilion">
              {t.expected}: {describeEvent(prediction.expected)}
            </span>
          )}
          {bugHunt === null || mode !== "bug-hunt" ? null : (
            <span className="ml-2 text-muted">{t.challengeHelp}</span>
          )}
        </p>
      </div>
    </footer>
  );
}
