import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type CardSpotlightProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Adapted from Aceternity UI Card Spotlight (https://ui.aceternity.com/components/card-spotlight)
 * Subtle border-only hover emphasis per docs/DESIGN.md (no glow, no blur, no gradient).
 */
export function CardSpotlight({
  children,
  className,
}: CardSpotlightProps): JSX.Element {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-plate)] border border-line bg-paper transition-colors duration-150 hover:border-ink/40",
        className,
      )}
    >
      {children}
    </div>
  );
}
