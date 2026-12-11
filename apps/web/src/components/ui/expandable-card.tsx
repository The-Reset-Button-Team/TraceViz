import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "../../lib/cn";
import { transitionFor, useSafeReducedMotion } from "../../lib/motion";

type ExpandableCardProps = {
  summary: ReactNode;
  details?: ReactNode;
  className?: string;
};

/**
 * Adapted from Aceternity UI Expandable Card (https://ui.aceternity.com/components/expandable-card)
 * Animates opacity/transform only, <= 160ms, interruptible.
 */
export function ExpandableCard({
  summary,
  details,
  className,
}: ExpandableCardProps): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const reduced = useSafeReducedMotion();

  return (
    <div
      className={cn(
        "rounded-[var(--radius-plate)] border border-line bg-paper p-3",
        className,
      )}
    >
      <div>{summary}</div>
      {details ? (
        <div className="mt-2 border-t border-line pt-2">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((e) => !e)}
            className="text-xs font-medium text-muted hover:text-ink"
          >
            {expanded ? "Hide details" : "Show details"}
          </button>
          <AnimatePresence>
            {expanded ? (
              <motion.div
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -2 }}
                transition={transitionFor(reduced, 0.15)}
                className="mt-2 text-xs text-muted"
              >
                {details}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}
    </div>
  );
}
