import { t } from "../i18n/en";
import { cn } from "../lib/cn";
import { useLabStore } from "../store/useLabStore";
import { StatefulButton } from "./ui/stateful-button";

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
        className="rounded-[var(--radius-control)] border border-ink px-3 py-1 text-xs hover:bg-paper-raised"
      >
        {t.newChallenge}
      </button>
    );
  }

  return (
    <div className="space-y-2" aria-live="polite">
      <p className="text-sm font-semibold">{t.bugHuntPrompt}</p>
      <p className="font-mono text-xs text-muted">
        {t.suspectStep}: {String(bugHunt.suspectSeq)}
      </p>

      {bugHunt.result === null ? (
        <StatefulButton type="button" status="idle" onClick={submitBugHunt}>
          {t.submitStep}
        </StatefulButton>
      ) : (
        <div
          className={cn(
            "space-y-1.5 rounded-[var(--radius-plate)] border p-3",
            bugHunt.result.correct
              ? "border-ink bg-paper-raised"
              : "border-vermilion bg-paper-raised",
          )}
        >
          <p
            className={cn(
              "flex items-center gap-1.5 text-sm font-semibold",
              bugHunt.result.correct ? "text-ink" : "text-vermilion",
            )}
          >
            <span aria-hidden="true" className="font-mono">
              {bugHunt.result.correct ? "[OK]" : "[X]"}
            </span>
            <span>{bugHunt.result.correct ? t.correct : t.incorrect}</span>
          </p>
          <p className="font-mono text-xs text-muted">
            {t.badStep}: {String(bugHunt.targetSeq)}
          </p>
          <p className="text-xs text-muted">
            {t.validationError}: {bugHunt.error}
          </p>
          <button
            type="button"
            onClick={newBugHunt}
            className="rounded-[var(--radius-control)] border border-ink bg-paper px-3 py-1 text-xs hover:bg-tint"
          >
            {t.newChallenge}
          </button>
        </div>
      )}
    </div>
  );
}
