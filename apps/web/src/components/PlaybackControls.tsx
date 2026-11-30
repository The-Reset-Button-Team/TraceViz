import { useEffect } from "react";
import { t } from "../i18n/en";
import { useLabStore } from "../store/useLabStore";

const speeds = [0.5, 1, 2, 4] as const;

export function PlaybackControls(): JSX.Element {
  const trace = useLabStore((state) => state.trace);
  const mode = useLabStore((state) => state.mode);
  const cursor = useLabStore((state) => state.cursor);
  const playing = useLabStore((state) => state.playing);
  const speed = useLabStore((state) => state.speed);
  const score = useLabStore((state) => state.score);
  const prediction = useLabStore((state) => state.prediction);
  const next = useLabStore((state) => state.next);
  const previous = useLabStore((state) => state.previous);
  const togglePlay = useLabStore((state) => state.togglePlay);
  const setSpeed = useLabStore((state) => state.setSpeed);

  useEffect(() => {
    if (!playing || trace === null) {
      return undefined;
    }
    const interval = window.setInterval(() => {
      const state = useLabStore.getState();
      if (state.trace === null || state.mode !== "watch") {
        useLabStore.setState({ playing: false });
        return;
      }
      if (state.cursor >= state.trace.events.length) {
        useLabStore.setState({ playing: false });
        return;
      }
      state.next();
    }, Math.max(80, 1000 / speed));
    return () => window.clearInterval(interval);
  }, [playing, speed, trace]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const state = useLabStore.getState();
      if (event.code === "Space") {
        event.preventDefault();
        togglePlay();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        previous();
      } else if (event.key === "Home") {
        event.preventDefault();
        state.setCursor(0);
      } else if (event.key === "End") {
        event.preventDefault();
        const activeTrace = state.trace;
        if (activeTrace !== null) {
          state.setCursor(
            state.mode === "bug-hunt"
              ? Math.max(0, activeTrace.events.length - 1)
              : activeTrace.events.length,
          );
        }
      } else if (event.key >= "1" && event.key <= "4") {
        const modes = ["watch", "predict", "simulate", "bug-hunt"] as const;
        const mode = modes[Number(event.key) - 1];
        if (mode !== undefined) {
          event.preventDefault();
          state.setMode(mode);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePlay, next, previous]);

  const atStart = cursor <= 0;
  const atEnd =
    trace === null ||
    (mode === "bug-hunt"
      ? cursor >= Math.max(0, trace.events.length - 1)
      : cursor >= trace.events.length);
  const mustPredict =
    mode === "predict" &&
    prediction === null &&
    trace !== null &&
    cursor < trace.events.length;
  const mustMove =
    mode === "simulate" &&
    trace !== null &&
    cursor < trace.events.length;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={previous}
        disabled={trace === null || atStart}
        className="border border-line px-2.5 py-1 text-xs disabled:opacity-40"
      >
        {t.previous}
      </button>
      <button
        type="button"
        onClick={togglePlay}
        disabled={trace === null || mode !== "watch"}
        className="border border-ink px-2.5 py-1 text-xs disabled:opacity-40"
      >
        {playing ? t.pause : t.play}
      </button>
      <button
        type="button"
        onClick={next}
        disabled={trace === null || atEnd || mustPredict || mustMove}
        className="border border-line px-2.5 py-1 text-xs disabled:opacity-40"
      >
        {t.next}
      </button>

      <label className="flex items-center gap-1 text-xs text-muted">
        {t.speed}
        <select
          value={String(speed)}
          onChange={(event) => setSpeed(Number(event.target.value))}
          className="border border-line bg-paper px-1 py-1 text-ink"
        >
          {speeds.map((value) => (
            <option key={String(value)} value={String(value)}>
              {String(value)}x
            </option>
          ))}
        </select>
      </label>

      {mode === "predict" ? (
        <span className="text-xs text-muted">
          {t.score}: {String(score.correct)}/{String(score.total)}
        </span>
      ) : null}
    </div>
  );
}
