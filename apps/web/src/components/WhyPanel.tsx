import { useCallback, useEffect, useState } from "react";
import { renderPredicate, renderWhyNot } from "@traceviz/core";
import { t } from "../i18n/en";
import { apiClient } from "../lib/api";
import { useLabStore } from "../store/useLabStore";
import type { TutorHintResponse } from "../types/api";
import { AnimatedModal } from "./ui/animated-modal";
import { CardSpotlight } from "./ui/card-spotlight";
import { ExpandableCard } from "./ui/expandable-card";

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
  const [helpOpen, setHelpOpen] = useState(false);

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
    <section aria-label={t.whyPanel} className="px-4 pb-4">
      <CardSpotlight className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            {t.whyPanel}
          </h2>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="text-[11px] font-medium text-muted underline hover:text-ink"
          >
            How to use
          </button>
        </div>

        {event === undefined ? (
          <div className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-dashed border-line bg-[var(--surface-2)] p-3 text-xs text-muted">
            <svg
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-ink"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <circle cx="8" cy="8" r="6" />
              <path d="M8 7v4M8 5h.01" />
            </svg>
            <div>
              <p className="font-medium text-ink">{t.selectEvent}</p>
              <p className="mt-0.5">
                Click any step chip in the Events rail below to inspect its
                verified predicate.
              </p>
            </div>
          </div>
        ) : (
          <ExpandableCard
            className="bg-[var(--surface-0)]"
            summary={
              <>
                <div className="mb-2.5 flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      aria-pressed={question === "why"}
                      onClick={() => setQuestion("why")}
                      className={`min-h-[32px] rounded-[var(--radius-control)] border px-2.5 py-1 text-xs font-medium ${
                        question === "why"
                          ? "border-ink bg-ink text-paper"
                          : "border-line bg-[var(--surface-1)] text-ink hover:bg-[var(--surface-2)]"
                      }`}
                    >
                      {t.why}
                    </button>
                    <button
                      type="button"
                      aria-pressed={question === "why-not"}
                      onClick={() => setQuestion("why-not")}
                      className={`min-h-[32px] rounded-[var(--radius-control)] border px-2.5 py-1 text-xs font-medium ${
                        question === "why-not"
                          ? "border-ink bg-ink text-paper"
                          : "border-line bg-[var(--surface-1)] text-ink hover:bg-[var(--surface-2)]"
                      }`}
                    >
                      {t.whyNot}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRephrase()}
                    disabled={loading}
                    className="min-h-[32px] rounded-[var(--radius-control)] border border-line bg-[var(--surface-1)] px-2.5 py-1 text-xs font-medium text-ink hover:bg-[var(--surface-2)] disabled:opacity-50"
                    data-testid="why-rephrase"
                  >
                    {loading ? t.rephrasing : t.rephrase}
                  </button>
                </div>
                <p
                  className="text-[13px] leading-6 text-ink"
                  aria-live="polite"
                  role="status"
                  data-testid="why-answer"
                >
                  {displayAnswer}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink">
                  <span
                    className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11px]"
                    data-testid="why-source"
                  >
                    {displaySource}
                  </span>
                  {rephrased?.filterReason && (
                    <span className="text-vermilion">{t.hintFallback}</span>
                  )}
                </div>
                {error && (
                  <p className="mt-1 text-xs text-vermilion" role="alert">
                    {error}
                  </p>
                )}
              </>
            }
            details={<p>{t.deterministicAnswer}</p>}
          />
        )}
      </CardSpotlight>

      <AnimatedModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="How to use this screen"
      >
        <ul className="space-y-2 text-xs text-ink">
          <li>
            <strong>Pseudocode (left):</strong> Tracks the active line of the
            verified trace. Hover a line in Watch mode to jump to its first step.
          </li>
          <li>
            <strong>Canvas (center):</strong> Displays replay-verified state
            frames. Use Arrow keys or Space to step.
          </li>
          <li>
            <strong>Inspector &amp; Why/Why not (right):</strong> Compare Before,
            After, and Changed state, or click an event chip below for a
            deterministic explanation.
          </li>
        </ul>
      </AnimatedModal>
    </section>
  );
}
