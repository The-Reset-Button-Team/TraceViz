import { cn } from "../../lib/cn";

export type ValidatorStage = "schema" | "replay" | "final_state" | "invariants";

type MultiStepLoaderProps = {
  loading: boolean;
  activeStage?: ValidatorStage;
  className?: string;
};

const STAGES: ReadonlyArray<{ id: ValidatorStage; label: string }> = [
  { id: "schema", label: "Schema check (zod)" },
  { id: "replay", label: "Deterministic replay" },
  { id: "final_state", label: "Final state match" },
  { id: "invariants", label: "Domain invariants" },
];

/**
 * Adapted from Aceternity UI Multi Step Loader (https://ui.aceternity.com/components/multi-step-loader)
 * Bound to real validator stages; never uses fake timers.
 */
export function MultiStepLoader({
  loading,
  activeStage = "replay",
  className,
}: MultiStepLoaderProps): JSX.Element | null {
  if (!loading) {
    return null;
  }

  const activeIdx = STAGES.findIndex((s) => s.id === activeStage);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "rounded-[var(--radius-plate)] border border-line bg-paper-raised p-4",
        className,
      )}
    >
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink">
        Verifying trace in worker…
      </p>
      <ol className="space-y-2 text-xs">
        {STAGES.map((stage, idx) => {
          const done = idx < activeIdx;
          const current = idx === activeIdx;
          return (
            <li
              key={stage.id}
              className={cn(
                "flex items-center gap-2 font-mono",
                current ? "font-semibold text-vermilion" : done ? "text-ink" : "text-muted",
              )}
            >
              <span aria-hidden="true">
                {done ? "[ok]" : current ? "[..]" : "[  ]"}
              </span>
              <span>{stage.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
