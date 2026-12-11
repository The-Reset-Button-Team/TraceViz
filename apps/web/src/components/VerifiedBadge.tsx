import { useLabStore } from "../store/useLabStore";
import { t } from "../i18n/en";

function CheckIcon(): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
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
        className="inline-flex min-h-[36px] items-center gap-2 rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-2.5 py-1 text-xs"
      >
        <span className="font-semibold text-ink">{t.challengeTrace}</span>
        <span className="hidden text-muted xl:inline">{t.challengeHelp}</span>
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
        className="inline-flex min-h-[36px] items-center gap-2 rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-2.5 py-1 text-xs"
      >
        <CheckIcon />
        <span className="font-semibold text-ink">{t.verified}</span>
        <span className="font-mono tabular-nums text-muted">{hash}</span>
        <span className="hidden font-mono tabular-nums text-muted xl:inline">
          {String(passed)}/{String(validated.invariants.length)}{" "}
          {t.invariantsPassed}
        </span>
      </span>
    );
  }

  return (
    <span
      role="status"
      className="inline-flex min-h-[36px] items-center gap-2 rounded-[var(--radius-control)] border border-vermilion bg-[var(--surface-1)] px-2.5 py-1 text-xs text-vermilion"
    >
      <span className="font-semibold">{t.notVerified}</span>
    </span>
  );
}
