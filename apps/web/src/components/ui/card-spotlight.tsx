import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type CardSpotlightProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Adapted from Aceternity UI Card Spotlight (https://ui.aceternity.com/components/card-spotlight)
 * Unified panel chrome using --surface-1, 12px radius, hairline border, and layered shadow.
 */
export function CardSpotlight({
  children,
  className,
}: CardSpotlightProps): JSX.Element {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-plate)] border border-line bg-[var(--surface-1)] shadow-[var(--shadow-plate)]",
        className,
      )}
    >
      {children}
    </div>
  );
}
