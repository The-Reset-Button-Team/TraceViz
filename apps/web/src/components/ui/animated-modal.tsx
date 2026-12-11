import { useEffect, useId, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "../../lib/cn";
import { transitionFor, useSafeReducedMotion } from "../../lib/motion";

type AnimatedModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
};

/**
 * Adapted from Aceternity UI Animated Modal (https://ui.aceternity.com/components/animated-modal)
 * No backdrop-filter (per docs/DESIGN.md); only listens for Escape while open.
 */
export function AnimatedModal({
  open,
  onClose,
  title,
  children,
  className,
}: AnimatedModalProps): JSX.Element {
  const titleId = useId();
  const reduced = useSafeReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={reduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0 }}
          transition={transitionFor(reduced, 0.15)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
            transition={transitionFor(reduced, 0.16)}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "w-full max-w-lg rounded-[var(--radius-plate)] border border-line bg-paper p-5 text-ink shadow-[var(--shadow-plate)]",
              className,
            )}
          >
            <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
              <h2 id={titleId} className="text-sm font-semibold">
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-[var(--radius-control)] border border-line px-2 py-0.5 text-xs text-muted hover:bg-paper-raised hover:text-ink"
              >
                Esc
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
