import { useCallback, useEffect, useState } from "react";
import { renderPredicate, renderWhyNot } from "@traceviz/core";
import { t } from "../i18n/en";
import { apiClient } from "../lib/api";
import { useLabStore } from "../store/useLabStore";
import type { TutorHintResponse } from "../types/api";

type Question = "why" | "why-not";

function parseInputSafely(inputText: string): unknown {
  try {
    return JSON.parse(inputText) as unknown;
  } catch {
    return {};
  }
}

export function WhyPanel(): JSX.Element | null {
  const trace = useLabStore((state) => state.trace);
  const mode = useLabStore((state) => state.mode);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const inspectedSeq = useLabStore((state) => state.inspectedSeq);
  const inputText = useLabStore((state) => state.inputText);
  const attemptHistory = useLabStore((state) => state.attemptHistory);

  const [question, setQuestion] = useState<Question>("why");
  const [rephrased, setRephrased] = useState<TutorHintResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRephrased(null);
    setError(null);
  }, [inspectedSeq, question, trace]);

  const source =
    mode === "bug-hunt" && bugHunt !== null ? bugHunt.trace : trace;
  const event =
    source !== null && inspectedSeq !== null
      ? source.events[inspectedSeq]
      : undefined;

  const handleRephrase = useCallback(async () => {
    if (source === null || event === undefined) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.requestTutorHint({
        algorithm: source.algorithm,
        input: parseInputSafely(inputText),
        seq: event.seq,
        level: "answer",
        attempts: attemptHistory,
      });
      setRephrased(res);
    } catch {
      setError(t.hintError);
      setRephrased(null);
    } finally {
      setLoading(false);
    }
  }, [source, event, inputText, attemptHistory]);

  if (source === null) {
    return null;
  }

  const templateAnswer =
    event === undefined
      ? undefined
      : question === "why"
        ? renderPredicate(source, event)
        : renderWhyNot(source, event);

  const displayAnswer = rephrased?.hint ?? templateAnswer;
  const displaySource = rephrased
    ? rephrased.source === "llm"
      ? t.hintSourceLlm
      : t.hintSourceTemplate
    : t.hintSourceTemplate;

  return (
    <section aria-label={t.whyPanel} className="border-t border-line p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
        {t.whyPanel}
      </h2>

      {event === undefined ? (
        <p className="text-xs text-muted">{t.selectEvent}</p>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between gap-1">
            <div className="flex gap-1">
              <button
                type="button"
                aria-pressed={question === "why"}
                onClick={() => setQuestion("why")}
                className={`border px-2 py-1 text-xs ${
                  question === "why"
                    ? "border-ink bg-ink text-paper"
                    : "border-line bg-paper"
                }`}
              >
                {t.why}
              </button>
              <button
                type="button"
                aria-pressed={question === "why-not"}
                onClick={() => setQuestion("why-not")}
                className={`border px-2 py-1 text-xs ${
                  question === "why-not"
                    ? "border-ink bg-ink text-paper"
                    : "border-line bg-paper"
                }`}
              >
                {t.whyNot}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleRephrase()}
              disabled={loading}
              className="border border-line bg-paper px-2 py-1 text-xs hover:bg-line disabled:opacity-50"
              data-testid="why-rephrase"
            >
              {loading ? t.rephrasing : t.rephrase}
            </button>
          </div>
          <p
            className="text-sm leading-6"
            aria-live="polite"
            role="status"
            data-testid="why-answer"
          >
            {displayAnswer}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink">
            <span className="rounded border border-line bg-paper px-1.5 py-0.5" data-testid="why-source">
              {displaySource}
            </span>
            {rephrased?.filterReason && (
              <span className="text-amber-700 dark:text-amber-300">{t.hintFallback}</span>
            )}
          </div>
          {error && (
            <p className="mt-1 text-xs text-red-700 dark:text-red-300" role="alert">
              {error}
            </p>
          )}
          <p className="mt-2 text-xs text-muted">
            {t.deterministicAnswer}
          </p>
        </>
      )}
    </section>
  );
}
