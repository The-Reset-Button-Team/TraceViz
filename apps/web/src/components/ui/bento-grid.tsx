import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type BentoGridProps = {
  children: ReactNode;
  className?: string;
};

export function BentoGrid({ children, className }: BentoGridProps): JSX.Element {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

type BentoGridItemProps = {
  title: string;
  description: string;
  header?: ReactNode;
  className?: string;
  onClick?: () => void;
};

/**
 * Adapted from Aceternity UI Bento Grid (https://ui.aceternity.com/components/bento-grid)
 * Uses 2/4-column layout and flat Paper/Ink/Vermilion surfaces per docs/DESIGN.md.
 */
export function BentoGridItem({
  title,
  description,
  header,
  className,
  onClick,
}: BentoGridItemProps): JSX.Element {
  const content = (
    <>
      {header ? <div className="mb-3">{header}</div> : null}
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 text-xs text-muted">{description}</p>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex flex-col justify-between rounded-[var(--radius-plate)] border border-line bg-paper p-4 text-left transition-colors hover:border-ink hover:bg-paper-raised",
          className,
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col justify-between rounded-[var(--radius-plate)] border border-line bg-paper p-4",
        className,
      )}
    >
      {content}
    </div>
  );
}
