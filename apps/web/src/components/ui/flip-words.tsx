import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "../../lib/cn";
import { transitionFor, useSafeReducedMotion } from "../../lib/motion";

type FlipWordsProps = {
  words: ReadonlyArray<string>;
  intervalMs?: number;
  className?: string;
};

/**
 * Adapted from Aceternity UI Flip Words (https://ui.aceternity.com/components/flip-words)
 * Skips rotation under prefers-reduced-motion.
 */
export function FlipWords({
  words,
  intervalMs = 2600,
  className,
}: FlipWordsProps): JSX.Element {
  const [index, setIndex] = useState(0);
  const reduced = useSafeReducedMotion();

  useEffect(() => {
    if (reduced || words.length <= 1) return undefined;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [reduced, words.length, intervalMs]);

  const current = words[index] ?? words[0] ?? "";

  if (reduced) {
    return (
      <span className={cn("inline-block text-vermilion", className)}>
        {words[0] ?? ""}
      </span>
    );
  }

  return (
    <span className={cn("relative inline-block min-w-[9ch]", className)}>
      <AnimatePresence mode="wait">
        <motion.span
          key={current}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={transitionFor(reduced, 0.16)}
          className="inline-block text-vermilion"
        >
          {current}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
