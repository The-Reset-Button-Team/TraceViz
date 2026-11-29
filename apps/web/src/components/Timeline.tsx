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
    const event = state.bugHunt?.trace.events[state.cursor] ?? trace.events[state.cursor];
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
  const label =
    mode === "bug-hunt"
      ? `${t.suspectStep} ${String(cursor)}`
      : `${t.step} ${String(cursor)} / ${String(trace?.events.length ?? 0)}`;

  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto grid w-full max-w-[1600px] gap-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <ModeSwitch />
          <label htmlFor="timeline" className="text-xs font-medium text-muted">
            {t.timeline}
          </label>
          <input
            id="timeline"
            type="range"
            min={0}
            max={max}
            value={Math.min(cursor, max)}
            onChange={(event) => setCursor(Number(event.target.value))}
            disabled={trace === null}
            className="min-w-[180px] flex-1 accent-vermilion"
            aria-label={t.timeline}
          />
          <span className="font-mono text-xs text-muted">{label}</span>
        </div>
        <p aria-live="polite" className="text-xs">
          {description()}
          {prediction === null || mode !== "predict" ? null : (
            <span className="ml-2 text-vermilion">
              {t.expected}: {describeEvent(prediction.expected)}
            </span>
          )}
          {bugHunt === null || mode !== "bug-hunt" ? null : (
            <span className="ml-2 text-muted">
              {t.challengeHelp}
            </span>
          )}
        </p>
      </div>
    </footer>
  );
}
