import { motion } from "motion/react";
import { cn } from "../../lib/cn";
import { transitionFor, useSafeReducedMotion } from "../../lib/motion";

export type AnimatedTabItem<T extends string> = {
  id: T;
  label: string;
  hint?: string;
  description?: string;
};

type AnimatedTabsProps<T extends string> = {
  items: ReadonlyArray<AnimatedTabItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  layoutId: string;
  ariaLabel: string;
  className?: string;
};

/**
 * Adapted from Aceternity UI Tabs (https://ui.aceternity.com/components/tabs)
 * Uses motion layoutId with Paper/Ink/Vermilion tokens and real button semantics.
 */
export function AnimatedTabs<T extends string>({
  items,
  activeId,
  onSelect,
  layoutId,
  ariaLabel,
  className,
}: AnimatedTabsProps<T>): JSX.Element {
  const reduced = useSafeReducedMotion();

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-plate)] border border-line bg-paper-raised p-1",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            aria-label={item.label}
            title={item.description}
            onClick={() => onSelect(item.id)}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 py-1 text-xs font-medium transition-colors",
              active ? "text-paper" : "text-ink hover:bg-paper/60",
            )}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                transition={transitionFor(reduced, 0.16)}
                className="absolute inset-0 rounded-[var(--radius-control)] bg-ink"
                aria-hidden="true"
              />
            ) : null}
            <span className="relative z-10">{item.label}</span>
            {item.hint ? (
              <kbd
                className={cn(
                  "relative z-10 rounded border px-1 font-mono text-[10px]",
                  active
                    ? "border-paper/40 text-paper/90"
                    : "border-line text-muted",
                )}
              >
                {item.hint}
              </kbd>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
