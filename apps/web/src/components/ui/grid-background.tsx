import { useId, type ReactNode } from "react";
import { cn } from "../../lib/cn";

type GridBackgroundProps = {
  children: ReactNode;
  className?: string;
  variant?: "dots" | "grid";
};

/**
 * Adapted from Aceternity UI Grid & Dot Backgrounds (https://ui.aceternity.com/components/grid-and-dot-backgrounds)
 * Uses SVG pattern instead of CSS gradients to comply with docs/DESIGN.md.
 */
export function GridBackground({
  children,
  className,
  variant = "dots",
}: GridBackgroundProps): JSX.Element {
  const patternId = useId();

  return (
    <div className={cn("relative overflow-hidden", className)}>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full text-ink/[0.06] dark:text-ink/[0.08]"
      >
        <defs>
          {variant === "dots" ? (
            <pattern
              id={patternId}
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1.5" cy="1.5" r="1" fill="currentColor" />
            </pattern>
          ) : (
            <pattern
              id={patternId}
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
