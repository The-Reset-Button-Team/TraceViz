import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "../../lib/cn";
import { transitionFor, useSafeReducedMotion } from "../../lib/motion";

export type HoverCardItem = {
  id: string;
  title: string;
  meta: string;
};

type CardHoverEffectProps = {
  items: ReadonlyArray<HoverCardItem>;
  activeId?: string;
  onSelect: (id: string) => void;
  className?: string;
};

/**
 * Adapted from Aceternity UI Card Hover Effect (https://ui.aceternity.com/components/card-hover-effect)
 * Flat Paper-raised hover highlight with layoutId; <= 160ms; no glow or gradient.
 */
export function CardHoverEffect({
  items,
  activeId,
  onSelect,
  className,
}: CardHoverEffectProps): JSX.Element {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const reduced = useSafeReducedMotion();

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {items.map((item, idx) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            onMouseEnter={() => setHoveredIndex(idx)}
            onMouseLeave={() => setHoveredIndex(null)}
            className={cn(
              "relative rounded-[var(--radius-plate)] border p-3 text-left transition-colors",
              active
                ? "border-vermilion bg-paper-raised"
                : "border-line bg-paper",
            )}
          >
            <AnimatePresence>
              {hoveredIndex === idx && !reduced ? (
                <motion.span
                  layoutId="algo-card-hover"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transitionFor(reduced, 0.14)}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[var(--radius-plate)] bg-paper-raised"
                />
              ) : null}
            </AnimatePresence>
            <div className="relative z-10">
              <p className="text-sm font-semibold text-ink">{item.title}</p>
              <p className="mt-1 font-mono text-[11px] text-muted">
                {item.meta}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
