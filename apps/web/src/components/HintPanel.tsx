/**
 * HintPanel — M5 B1 hint ladder + rephrase UI
 *
 * Shows a three-level hint ladder (question -> pointer -> answer).
 * Answer is locked until N=3 failed attempts for the current seq.
 * "Rephrase" button calls POST /tutor/hint.
 * Always shows source label: "template" or "AI paraphrase".
 * Falls back to template on error or filter rejection.
 * Never shows unvalidated text.
 */

import { useCallback, useEffect, useState } from "react";
import { buildHintLadder, hintForAttempt } from "@traceviz/core";
import type { HintLadder, HintLevel } from "@traceviz/core";
import { t } from "../i18n/en";
import { apiClient } from "../lib/api";
import { useLabStore } from "../store/useLabStore";
import type { TutorHintResponse } from "../types/api";
import { CardSpotlight } from "./ui/card-spotlight";

const ANSWER_THRESHOLD = 3;

function parseInputSafely(inputText: string): unknown {
  try {
    return JSON.parse(inputText) as unknown;
  } catch {
    return {};
  }
}

export function HintPanel(): JSX.Element | null {
  const trace = useLabStore((state) => state.trace);
  const mode = useLabStore((state) => state.mode);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const inspectedSeq = useLabStore((state) => state.inspectedSeq);
  const inputText = useLabStore((state) => state.inputText);
  const attemptHistory = useLabStore((state) => state.attemptHistory);

  const [rephraseResult, setRephraseResult] =
    useState<TutorHintResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset rephrase when seq or trace changes
  useEffect(() => {
    setRephraseResult(null);
    setError(null);
  }, [inspectedSeq, trace]);

  const source =
    mode === "bug-hunt" && bugHunt !== null ? bugHunt.trace : trace;
  const event =
    source !== null && inspectedSeq !== null
      ? source.events[inspectedSeq]
      : undefined;

  const failedAttempts =
    event === undefined
      ? 0
      : attemptHistory.filter((a) => a.seq === event.seq && !a.correct).length;

  const ladder: HintLadder | null =
    source !== null && event !== undefined
      ? buildHintLadder(source, event)
      : null;

  const templateHint =
    ladder !== null
      ? hintForAttempt(ladder, failedAttempts, ANSWER_THRESHOLD)
      : null;

  const handleRephrase = useCallback(async () => {
    if (source === null || event === undefined || templateHint === null) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.requestTutorHint({
        algorithm: source.algorithm,
        input: parseInputSafely(inputText),
        seq: event.seq,
        level: templateHint.level,
        attempts: attemptHistory,
      });
      setRephraseResult(result);
    } catch {
      setError(t.hintError);
      setRephraseResult(null);
    } finally {
      setLoading(false);
    }
  }, [source, event, templateHint, inputText, attemptHistory]);

  if (source === null || event === undefined || templateHint === null) {
    return null;
  }

  const answerAllowed = failedAttempts >= ANSWER_THRESHOLD;

  const displayHint = rephraseResult?.hint ?? templateHint.text;
  const displaySource = rephraseResult
    ? rephraseResult.source === "llm"
      ? t.hintSourceLlm
      : t.hintSourceTemplate
    : t.hintSourceTemplate;
  const displayPromptVersion = rephraseResult?.promptVersion ?? null;
  const wasFiltered = rephraseResult?.filterReason != null;

  const levels: HintLevel[] = ["question", "pointer", "answer"];
  const currentLevel = templateHint.level;

  return (
    <section
      aria-label={t.hintPanel}
      className="px-4 pb-4"
      data-testid="hint-panel"
    >
      <CardSpotlight className="p-4">
        <h2 className="mb-3 border-b border-line pb-2 text-[11px] font-semibold uppercase tracking-widest text-muted">
          {t.hintPanel}
        </h2>

      {/* Hint ladder indicators */}
      <div className="mb-2 flex gap-1" role="list" aria-label="Hint levels">
        {levels.map((level) => {
          const isActive = level === currentLevel;
          const isLocked = level === "answer" && !answerAllowed;
          return (
            <span
              key={level}
              role="listitem"
              className={`border px-2 py-0.5 text-xs ${
                isActive
                  ? "border-ink bg-ink text-paper"
                  : isLocked
                    ? "border-dashed border-line bg-paper text-muted"
                    : "border-line bg-paper"
              }`}
              aria-current={isActive ? "step" : undefined}
            >
              {level}
              {isLocked ? " [locked]" : ""}
            </span>
          );
        })}
      </div>

      {/* Answer lock notice */}
      {!answerAllowed && (
        <p className="mb-2 text-xs text-muted">
          {t.answerLockedPrefix} {String(ANSWER_THRESHOLD)}{" "}
          {t.answerLockedSuffix}
        </p>
      )}

      {/* Hint text */}
      <p
        className="text-sm leading-6"
        aria-live="polite"
        role="status"
        data-testid="hint-text"
      >
        {displayHint}
      </p>

      {/* Source badge */}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink">
        <span
          className="rounded border border-line bg-paper px-1.5 py-0.5"
          data-testid="hint-source"
        >
          {displaySource}
        </span>
        {displayPromptVersion && (
          <span
            className="rounded border border-line bg-paper px-1.5 py-0.5"
            data-testid="hint-prompt-version"
          >
            {displayPromptVersion}
          </span>
        )}
        {wasFiltered && (
          <span className="text-vermilion" data-testid="hint-filtered">
            {t.hintFallback}
          </span>
        )}
      </div>

      {/* Error */}
      {error && (
        <p className="mt-1 text-xs text-vermilion" role="alert">
          {error}
        </p>
      )}

      {/* Rephrase button */}
      <button
        type="button"
        onClick={() => void handleRephrase()}
        disabled={loading}
        className="mt-3 min-h-[36px] rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-ink hover:bg-[var(--surface-3)] disabled:opacity-50"
        data-testid="hint-rephrase"
      >
        {loading ? t.rephrasing : t.rephrase}
      </button>
      </CardSpotlight>
    </section>
  );
}
