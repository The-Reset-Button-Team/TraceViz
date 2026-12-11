import { useState } from "react";
import { cn } from "../../lib/cn";

type CodeBlockProps = {
  code: string;
  title?: string;
  defaultCollapsed?: boolean;
  className?: string;
};

/**
 * Adapted from Aceternity UI Code Block (https://ui.aceternity.com/components/code-block)
 * Collapsible monospace JSON viewer in Paper/Ink/Vermilion tokens.
 */
export function CodeBlock({
  code,
  title,
  defaultCollapsed = false,
  className,
}: CodeBlockProps): JSX.Element {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  return (
    <div
      className={cn(
        "rounded-[var(--radius-control)] border border-line bg-paper-raised",
        className,
      )}
    >
      {title ? (
        <div className="flex items-center justify-between border-b border-line px-2.5 py-1">
          <span className="font-mono text-[11px] font-medium text-muted">
            {title}
          </span>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            className="text-[11px] text-muted hover:text-ink"
          >
            {collapsed ? "Expand" : "Collapse"}
          </button>
        </div>
      ) : null}
      {collapsed ? null : (
        <pre className="max-h-56 overflow-auto whitespace-pre-wrap p-2.5 font-mono text-xs tabular-nums text-ink">
          {code}
        </pre>
      )}
    </div>
  );
}
