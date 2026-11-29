import { useState } from "react";
import {
  renderPredicate,
  renderWhyNot,
} from "@traceviz/core";
import { t } from "../i18n/en";
import { useLabStore } from "../store/useLabStore";

type Question = "why" | "why-not";

export function WhyPanel(): JSX.Element | null {
  const trace = useLabStore((state) => state.trace);
  const mode = useLabStore((state) => state.mode);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const inspectedSeq = useLabStore((state) => state.inspectedSeq);
  const [question, setQuestion] = useState<Question>("why");

  const source =
    mode === "bug-hunt" && bugHunt !== null ? bugHunt.trace : trace;
  if (source === null) {
    return null;
  }

  const event =
    inspectedSeq === null ? undefined : source.events[inspectedSeq];
  const answer =
    event === undefined
      ? undefined
      : question === "why"
        ? renderPredicate(source, event)
        : renderWhyNot(source, event);

  return (
    <section aria-label={t.whyPanel} className="border-t border-line p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
        {t.whyPanel}
      </h2>

      {event === undefined ? (
        <p className="text-xs text-muted">{t.selectEvent}</p>
      ) : (
        <>
          <div className="mb-2 flex gap-1">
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
          <p
            className="text-sm leading-6"
            aria-live="polite"
            role="status"
          >
            {answer}
          </p>
          <p className="mt-2 text-xs text-muted">
            {t.deterministicAnswer}
          </p>
        </>
      )}
    </section>
  );
}
