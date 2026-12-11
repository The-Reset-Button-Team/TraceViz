import { useMemo } from "react";
import { eventSignature } from "@traceviz/core";
import { t } from "../i18n/en";
import { cn } from "../lib/cn";
import { describeEvent } from "../lib/describe";
import { buildPredictionOptions } from "../lib/quiz";
import { useLabStore } from "../store/useLabStore";
import { StatefulButton } from "./ui/stateful-button";

function computeStreak(history: ReadonlyArray<{ correct: boolean }>): number {
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i]?.correct) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function PredictPanel(): JSX.Element | null {
  const mode = useLabStore((state) => state.mode);
  const trace = useLabStore((state) => state.trace);
  const validated = useLabStore((state) => state.validated);
  const cursor = useLabStore((state) => state.cursor);
  const prediction = useLabStore((state) => state.prediction);
  const score = useLabStore((state) => state.score);
  const attemptHistory = useLabStore((state) => state.attemptHistory);
  const makePrediction = useLabStore((state) => state.makePrediction);
  const advancePrediction = useLabStore(
    (state) => state.advancePrediction,
  );
  const setCursor = useLabStore((state) => state.setCursor);

  const expected = trace?.events[cursor];
  const options = useMemo(
    () =>
      expected === undefined || trace === null
        ? []
        : buildPredictionOptions(expected, trace),
    [expected, trace],
  );

  if (mode !== "predict" || trace === null || validated === null) {
    return null;
  }

  const streak = computeStreak(attemptHistory);

  if (cursor >= trace.events.length) {
    return (
      <div className="space-y-2" aria-live="polite">
        <p className="text-sm font-semibold">{t.complete}</p>
        <p className="font-mono text-xs text-muted">
          {t.score}: {String(score.correct)} / {String(score.total)}
        </p>
        <button
          type="button"
          onClick={() => setCursor(0)}
          className="rounded-[var(--radius-control)] border border-ink px-3 py-1 text-xs hover:bg-paper-raised"
        >
          {t.restart}
        </button>
      </div>
    );
  }

  if (prediction !== null) {
    const ok = prediction.result.correct;
    return (
      <div
        className={cn(
          "space-y-2 rounded-[var(--radius-plate)] border p-3",
          ok
            ? "border-ink bg-paper-raised"
            : "border-vermilion bg-paper-raised",
        )}
        aria-live="assertive"
      >
        <p
          className={cn(
            "flex items-center gap-1.5 text-sm font-semibold",
            ok ? "text-ink" : "text-vermilion",
          )}
        >
          {ok ? (
            <svg
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 8.5l3 3 7-7" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          )}
          <span>{ok ? t.correct : t.incorrect}</span>
        </p>
        <p className="text-xs text-muted">
          {t.expected}: {describeEvent(prediction.expected)}
        </p>
        <p className="text-xs text-muted">
          {t.yourChoice}: {describeEvent(prediction.chosen)}
        </p>
        <StatefulButton
          type="button"
          status={ok ? "success" : "error"}
          onClick={advancePrediction}
        >
          {t.nextStep}
        </StatefulButton>
      </div>
    );
  }

  return (
    <div className="space-y-2.5" role="group" aria-label={t.predictPrompt}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{t.predictPrompt}</p>
        {streak > 0 ? (
          <span className="rounded-[var(--radius-control)] border border-line bg-paper-raised px-2 py-0.5 font-mono text-[11px] text-ink">
            Streak: {String(streak)}
          </span>
        ) : null}
      </div>
      <ol className="grid gap-2 sm:grid-cols-2">
        {options.map((option, idx) => (
          <li key={eventSignature(option)}>
            <button
              type="button"
              onClick={() => makePrediction(option)}
              className="flex min-h-[36px] w-full items-start gap-2 rounded-[var(--radius-plate)] border border-line bg-[var(--surface-0)] px-3 py-2 text-left text-xs hover:border-ink hover:bg-[var(--surface-2)]"
            >
              <span className="mt-0.5 shrink-0 rounded border border-line bg-paper-raised px-1 font-mono text-[10px] text-muted">
                {String.fromCharCode(65 + idx)}
              </span>
              <span>{describeEvent(option)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
