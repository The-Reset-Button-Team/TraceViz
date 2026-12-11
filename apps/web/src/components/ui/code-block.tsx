import { useState, type ReactNode } from "react";
import { cn } from "../../lib/cn";

type CodeBlockProps = {
  code: string;
  title?: string;
  defaultCollapsed?: boolean;
  className?: string;
};

function highlightJsonLine(line: string, lineIdx: number): ReactNode {
  const keyMatch = /^(\s*)("[^"]+")(:)(.*)$/.exec(line);
  if (keyMatch) {
    const [, indent, key, colon, rest] = keyMatch;
    return (
      <span key={lineIdx}>
        {indent}
        <span className="font-medium text-ink">{key}</span>
        <span className="text-muted">{colon}</span>
        <span className="text-vermilion">{rest}</span>
      </span>
    );
  }
  const numMatch = /^(\s*)(-?\d+(?:\.\d+)?)(,?)$/.exec(line);
  if (numMatch) {
    const [, indent, num, comma] = numMatch;
    return (
      <span key={lineIdx}>
        {indent}
        <span className="text-vermilion">{num}</span>
        <span className="text-muted">{comma}</span>
      </span>
    );
  }
  return <span key={lineIdx}>{line}</span>;
}

/**
 * Adapted from Aceternity UI Code Block (https://ui.aceternity.com/components/code-block)
 * Collapsible syntax-tinted JSON viewer in Paper/Ink/Vermilion tokens.
 */
export function CodeBlock({
  code,
  title,
  defaultCollapsed = false,
  className,
}: CodeBlockProps): JSX.Element {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const lines = code.split("\n");

  return (
    <div
      className={cn(
        "rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)]",
        className,
      )}
    >
      {title ? (
        <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
            {title}
          </span>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            className="text-[11px] font-medium text-muted hover:text-ink"
          >
            {collapsed ? "Expand" : "Collapse"}
          </button>
        </div>
      ) : null}
      {collapsed ? null : (
        <pre
          tabIndex={0}
          aria-label={title ?? "JSON payload"}
          className="max-h-52 overflow-auto whitespace-pre-wrap p-3 font-mono text-xs leading-5 tabular-nums text-ink focus-visible:outline focus-visible:outline-2"
        >
          {lines.map((line, idx) => (
            <span key={idx} className="block">
              {highlightJsonLine(line, idx)}
            </span>
          ))}
        </pre>
      )}
    </div>
  );
}
