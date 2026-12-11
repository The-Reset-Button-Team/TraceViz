import { useEffect, useState } from "react";
import { t } from "../i18n/en";
import { useLabStore } from "../store/useLabStore";
import { ShortcutModal } from "./ShortcutModal";
import { AnimatedTooltip } from "./ui/animated-tooltip";
import { MovingBorderButton } from "./ui/moving-border";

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
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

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
      if (event.key === "?") {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (event.code === "Space") {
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
        const nextMode = modes[Number(event.key) - 1];
        if (nextMode !== undefined) {
          event.preventDefault();
          state.setMode(nextMode);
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
      <div
        role="group"
        aria-label="Playback controls"
        className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] p-0.5"
      >
        <AnimatedTooltip label={t.previous} shortcut="←">
          <button
            type="button"
            onClick={previous}
            disabled={trace === null || atStart}
            className="min-h-[32px] rounded-[6px] px-2.5 py-1 text-xs font-medium text-ink hover:bg-[var(--surface-3)] disabled:opacity-40"
          >
            {t.previous}
          </button>
        </AnimatedTooltip>

        <AnimatedTooltip label={playing ? t.pause : t.play} shortcut="Space">
          <MovingBorderButton
            type="button"
            onClick={togglePlay}
            disabled={trace === null || mode !== "watch"}
            active={!playing && mode === "watch"}
            className="min-h-[32px]"
          >
            {playing ? t.pause : t.play}
          </MovingBorderButton>
        </AnimatedTooltip>

        <AnimatedTooltip label={t.next} shortcut="→">
          <button
            type="button"
            onClick={next}
            disabled={trace === null || atEnd || mustPredict || mustMove}
            className="min-h-[32px] rounded-[6px] px-2.5 py-1 text-xs font-medium text-ink hover:bg-[var(--surface-3)] disabled:opacity-40"
          >
            {t.next}
          </button>
        </AnimatedTooltip>
      </div>

      <AnimatedTooltip label={t.speed}>
        <label className="flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-[var(--surface-1)] px-2.5 py-1 text-xs text-muted">
          <span>{t.speed}</span>
          <select
            value={String(speed)}
            onChange={(event) => setSpeed(Number(event.target.value))}
            className="bg-transparent font-mono text-ink focus-visible:outline-none"
          >
            {speeds.map((value) => (
              <option key={String(value)} value={String(value)}>
                {String(value)}x
              </option>
            ))}
          </select>
        </label>
      </AnimatedTooltip>

      <AnimatedTooltip label={t.keyboardShortcuts} shortcut="?">
        <button
          type="button"
          data-testid="shortcuts-open"
          aria-label={t.keyboardShortcuts}
          onClick={() => setShortcutsOpen(true)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-line bg-[var(--surface-1)] font-mono text-xs text-muted hover:bg-[var(--surface-2)] hover:text-ink"
        >
          ?
        </button>
      </AnimatedTooltip>

      {mode === "predict" ? (
        <span className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-ink">
          {t.score}: {String(score.correct)}/{String(score.total)}
        </span>
      ) : null}

      <ShortcutModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
