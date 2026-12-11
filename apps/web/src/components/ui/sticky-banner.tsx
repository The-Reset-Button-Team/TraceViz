import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type StickyBannerProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Adapted from Aceternity UI Sticky Banner (https://ui.aceternity.com/components/sticky-banner)
 * For non-critical notices only (e.g. Study mode active); never for verification errors.
 */
export function StickyBanner({
  children,
  className,
}: StickyBannerProps): JSX.Element {
  return (
    <div
      role="note"
      className={cn(
        "border-b border-line bg-paper-raised px-4 py-1.5 text-center text-xs text-ink",
        className,
      )}
    >
      {children}
    </div>
  );
}
