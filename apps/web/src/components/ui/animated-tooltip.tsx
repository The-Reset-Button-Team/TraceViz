import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "../../lib/cn";
import { transitionFor, useSafeReducedMotion } from "../../lib/motion";

type AnimatedTooltipProps = {
  label: string;
  shortcut?: string;
  children: ReactNode;
  className?: string;
};

/**
 * Adapted from Aceternity UI Animated Tooltip (https://ui.aceternity.com/components/animated-tooltip)
 * Flat Paper/Ink/Vermilion styling per docs/DESIGN.md; <= 160ms interruptible motion.
 */
export function AnimatedTooltip({
  label,
  shortcut,
  children,
  className,
}: AnimatedTooltipProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const reduced = useSafeReducedMotion();

  return (
    <span
      className={cn("relative inline-flex items-center", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span aria-describedby={open ? tooltipId : undefined}>{children}</span>
      <AnimatePresence>
        {open ? (
          <motion.span
            id={tooltipId}
            role="tooltip"
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 2, scale: 0.96 }}
            transition={transitionFor(reduced, 0.14)}
            className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 -translate-x-1/2 whitespace-nowrap rounded-[var(--radius-control)] border border-line bg-ink px-2 py-1 text-[11px] font-medium text-paper shadow-[var(--shadow-plate)]"
          >
            <span>{label}</span>
            {shortcut ? (
              <kbd className="ml-1.5 rounded border border-paper/30 px-1 py-0.5 font-mono text-[10px]">
                {shortcut}
              </kbd>
            ) : null}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}
