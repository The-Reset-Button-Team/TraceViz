import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export type ButtonState = "idle" | "loading" | "success" | "error";

type StatefulButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  status?: ButtonState;
  children: ReactNode;
};

/**
 * Adapted from Aceternity UI Stateful Button (https://ui.aceternity.com/components/stateful-button)
 * Driven strictly by real grading / validation results, never by timers or optimistic state.
 */
export function StatefulButton({
  status = "idle",
  children,
  className,
  disabled,
  ...rest
}: StatefulButtonProps): JSX.Element {
  return (
    <button
      {...rest}
      disabled={disabled || status === "loading"}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40",
        status === "error"
          ? "border-vermilion bg-paper text-vermilion"
          : status === "success"
            ? "border-ink bg-ink text-paper"
            : "border-ink bg-ink text-paper hover:opacity-90",
        className,
      )}
    >
      {status === "success" ? (
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M3 8.5l3 3 7-7" />
        </svg>
      ) : status === "error" ? (
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      ) : null}
      <span>{children}</span>
    </button>
  );
}
