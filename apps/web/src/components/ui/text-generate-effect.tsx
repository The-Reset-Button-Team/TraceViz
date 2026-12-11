import { motion } from "motion/react";
import { cn } from "../../lib/cn";
import { transitionFor, useSafeReducedMotion } from "../../lib/motion";

type TextGenerateEffectProps = {
  text: string;
  className?: string;
};

/**
 * Adapted from Aceternity UI Text Generate Effect (https://ui.aceternity.com/components/text-generate-effect)
 * Full text is in the DOM immediately via sr-only; animation is skipped under prefers-reduced-motion.
 */
export function TextGenerateEffect({
  text,
  className,
}: TextGenerateEffectProps): JSX.Element {
  const reduced = useSafeReducedMotion();

  if (reduced) {
    return <span className={className}>{text}</span>;
  }

  const words = text.split(" ");

  return (
    <span className={cn("inline", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, idx) => (
          <motion.span
            key={`${word}-${String(idx)}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ ...transitionFor(reduced, 0.14), delay: idx * 0.03 }}
            className="inline-block mr-[0.25em]"
          >
            {word}
          </motion.span>
        ))}
      </span>
    </span>
  );
}
