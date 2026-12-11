import { t } from "../i18n/en";

type Props = {
  message: string;
};

export function ErrorPanel({ message }: Props): JSX.Element {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-plate)] border-2 border-vermilion bg-[var(--surface-1)] p-5 shadow-[var(--shadow-plate)]"
    >
      <div className="flex items-center gap-2">
        <svg
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-vermilion"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="8" cy="8" r="6" />
          <path d="M8 5v3.5M8 11h.01" />
        </svg>
        <p className="text-sm font-semibold text-vermilion">
          {t.notVerified}
        </p>
      </div>
      <p className="mt-2 font-mono text-[13px] text-ink">{message}</p>
      <p className="mt-2 text-xs text-muted">{t.renderNothing}</p>
    </div>
  );
}
