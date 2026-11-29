import { t } from "../i18n/en";
import { useLabStore } from "../store/useLabStore";

export function BugHuntPanel(): JSX.Element | null {
  const mode = useLabStore((state) => state.mode);
  const trace = useLabStore((state) => state.trace);
  const validated = useLabStore((state) => state.validated);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const newBugHunt = useLabStore((state) => state.newBugHunt);
  const submitBugHunt = useLabStore((state) => state.submitBugHunt);

  if (mode !== "bug-hunt" || trace === null || validated === null) {
    return null;
  }

  if (bugHunt === null) {
    return (
      <button
        type="button"
        onClick={newBugHunt}
        className="border border-ink px-3 py-1 text-xs"
      >
        {t.newChallenge}
      </button>
    );
  }

  return (
    <div className="space-y-2" aria-live="polite">
      <p className="text-sm font-semibold">{t.bugHuntPrompt}</p>
      <p className="text-xs text-muted">
        {t.suspectStep}: {String(bugHunt.suspectSeq)}
      </p>

      {bugHunt.result === null ? (
        <button
          type="button"
          onClick={submitBugHunt}
          className="border border-ink bg-ink px-3 py-1 text-xs text-paper"
        >
          {t.submitStep}
        </button>
      ) : (
        <div className="space-y-1">
          <p
            className={`text-sm font-semibold ${
              bugHunt.result.correct ? "text-ink" : "text-vermilion"
            }`}
          >
            {bugHunt.result.correct ? t.correct : t.incorrect}
          </p>
          <p className="text-xs text-muted">
            {t.badStep}: {String(bugHunt.targetSeq)}
          </p>
          <p className="text-xs text-muted">
            {t.validationError}: {bugHunt.error}
          </p>
          <button
            type="button"
            onClick={newBugHunt}
            className="border border-ink px-3 py-1 text-xs"
          >
            {t.newChallenge}
          </button>
        </div>
      )}
    </div>
  );
}
