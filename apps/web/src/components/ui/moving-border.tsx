import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { useSafeReducedMotion } from "../../lib/motion";

type MovingBorderButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  children: ReactNode;
};

/**
 * Adapted from Aceternity UI Moving Border (https://ui.aceternity.com/components/moving-border)
 * Styled strictly per docs/DESIGN.md: crisp solid Vermilion accent border when idle/active,
 * solid Ink button when playing. No gradients, no blur, no glow, no color transition lag.
 */
export function MovingBorderButton({
  active = false,
  className,
  children,
  disabled,
  ...rest
}: MovingBorderButtonProps): JSX.Element {
  const reduced = useSafeReducedMotion();

  return (
    <button
      {...rest}
      disabled={disabled}
      className={cn(
        "relative inline-flex min-h-[36px] items-center justify-center rounded-[var(--radius-control)] border px-3.5 py-1.5 text-[13px] font-medium disabled:opacity-40",
        active && !disabled
          ? "border-vermilion bg-[var(--surface-1)] text-ink hover:bg-[var(--surface-2)]"
          : "border-ink bg-ink text-paper hover:opacity-90",
        active && !disabled && !reduced ? "ring-1 ring-vermilion/30" : "",
        className,
      )}
    >
      {active && !disabled ? (
        <span
          aria-hidden="true"
          className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-vermilion"
        />
      ) : null}
      {children}
    </button>
  );
}
