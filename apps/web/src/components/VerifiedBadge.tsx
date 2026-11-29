import { useLabStore } from "../store/useLabStore";
import { t } from "../i18n/en";

function CheckIcon(): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5"
      aria-hidden="true"
    >
      <path
        d="M3 8.5l3 3 7-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  );
}

export function VerifiedBadge(): JSX.Element {
  const mode = useLabStore((state) => state.mode);
  const validated = useLabStore((state) => state.validated);
  const error = useLabStore((state) => state.error);

  if (mode === "bug-hunt" && error === null && validated !== null) {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-2 border border-ink px-2.5 py-1 text-xs"
      >
        <span className="font-semibold">{t.challengeTrace}</span>
        <span className="text-muted">{t.challengeHelp}</span>
      </span>
    );
  }

  if (validated !== null && error === null) {
    const hash = validated.hash.replace("fnv1a64:", "").slice(0, 8);
    const passed = validated.invariants.filter(
      (invariant) => invariant.ok,
    ).length;
    return (
      <span
        role="status"
        className="inline-flex items-center gap-2 border border-ink px-2.5 py-1 text-xs"
      >
        <CheckIcon />
        <span className="font-semibold">{t.verified}</span>
        <span className="font-mono text-muted">{hash}</span>
        <span className="text-muted">
          {String(passed)}/{String(validated.invariants.length)}{" "}
          {t.invariantsPassed}
        </span>
      </span>
    );
  }

  return (
    <span
      role="status"
      className="inline-flex items-center gap-2 border border-vermilion px-2.5 py-1 text-xs text-vermilion"
    >
      <span className="font-semibold">{t.notVerified}</span>
    </span>
  );
}
