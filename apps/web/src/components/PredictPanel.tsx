import { useMemo } from "react";
import { eventSignature } from "@traceviz/core";
import { t } from "../i18n/en";
import { describeEvent } from "../lib/describe";
import { buildPredictionOptions } from "../lib/quiz";
import { useLabStore } from "../store/useLabStore";

export function PredictPanel(): JSX.Element | null {
  const mode = useLabStore((state) => state.mode);
  const trace = useLabStore((state) => state.trace);
  const validated = useLabStore((state) => state.validated);
  const cursor = useLabStore((state) => state.cursor);
  const prediction = useLabStore((state) => state.prediction);
  const score = useLabStore((state) => state.score);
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

  if (cursor >= trace.events.length) {
    return (
      <div className="space-y-2" aria-live="polite">
        <p className="text-sm font-semibold">{t.complete}</p>
        <p className="text-xs text-muted">
          {t.score}: {String(score.correct)} / {String(score.total)}
        </p>
        <button
          type="button"
          onClick={() => setCursor(0)}
          className="border border-ink px-3 py-1 text-xs"
        >
          {t.restart}
        </button>
      </div>
    );
  }

  if (prediction !== null) {
    return (
      <div className="space-y-2" aria-live="assertive">
        <p
          className={`text-sm font-semibold ${
            prediction.result.correct ? "text-ink" : "text-vermilion"
          }`}
        >
          {prediction.result.correct ? t.correct : t.incorrect}
        </p>
        <p className="text-xs text-muted">
          {t.expected}: {describeEvent(prediction.expected)}
        </p>
        <p className="text-xs text-muted">
          {t.yourChoice}: {describeEvent(prediction.chosen)}
        </p>
        <button
          type="button"
          onClick={advancePrediction}
          className="border border-ink bg-ink px-3 py-1 text-xs text-paper"
        >
          {t.nextStep}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2" role="group" aria-label={t.predictPrompt}>
      <p className="text-sm font-semibold">{t.predictPrompt}</p>
      <ol className="grid gap-2">
        {options.map((option) => (
          <li key={eventSignature(option)}>
            <button
              type="button"
              onClick={() => makePrediction(option)}
              className="w-full border border-line bg-paper px-3 py-2 text-left text-xs hover:border-ink hover:bg-paper-raised"
            >
              {describeEvent(option)}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
