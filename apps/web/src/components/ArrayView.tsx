import type { TraceEvent, TraceState } from "@traceviz/core";

type Props = {
  state: TraceState;
  event: TraceEvent | undefined;
  interactive?: boolean;
  selected?: readonly number[];
  onSelect?: (index: number) => void;
};

function labelsFor(
  event: TraceEvent | undefined,
): Map<number, string> {
  const labels = new Map<number, string>();
  if (event === undefined) {
    return labels;
  }
  switch (event.type) {
    case "compare":
      labels.set(event.payload.i, "i");
      if (event.payload.j !== undefined) {
        labels.set(event.payload.j, "j");
      }
      break;
    case "swap":
      labels.set(event.payload.i, "i");
      labels.set(event.payload.j, "j");
      break;
    case "write":
      labels.set(event.payload.index, "write");
      break;
    default:
      break;
  }
  return labels;
}

function displayScalar(value: unknown): string {
  return value === undefined ? "undefined" : String(value);
}

export function ArrayView({
  state,
  event,
  interactive = false,
  selected = [],
  onSelect,
}: Props): JSX.Element {
  const array = state.array ?? [];
  const labels = labelsFor(event);
  const selectedSet = new Set(selected);
  const vars = Object.entries(state.vars ?? {});

  if (array.length === 0) {
    return (
      <p className="font-mono text-sm text-muted">Empty array.</p>
    );
  }

  const cellSize = array.length <= 8 ? 64 : array.length <= 16 ? 50 : 38;
  const gap = array.length <= 8 ? 16 : array.length <= 16 ? 12 : 8;
  const step = cellSize + gap;
  const padX = 20;
  const width = Math.max(320, padX * 2 + array.length * step - gap);
  const height = cellSize + 84;
  const y = 38;

  return (
    <div className="w-full space-y-4">
      {state.target !== undefined || vars.length > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          {state.target !== undefined ? (
            <span className="rounded-[var(--radius-control)] border border-vermilion/40 bg-[var(--surface-2)] px-2.5 py-1 font-mono tabular-nums text-ink">
              target = {String(state.target)}
            </span>
          ) : null}
          {vars.map(([name, value]) => (
            <span
              key={name}
              className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-2.5 py-1 font-mono tabular-nums text-ink"
            >
              {name} = {displayScalar(value)}
            </span>
          ))}
        </div>
      ) : null}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${String(width)} ${String(height)}`}
          width={array.length <= 14 ? undefined : width}
          style={array.length <= 14 ? { maxWidth: `${String(width)}px` } : undefined}
          role="img"
          aria-label={`Array of ${String(array.length)} values`}
          className="mx-auto block h-auto w-full"
        >
          <title>Array values and indices</title>
          {array.map((value, index) => {
            const active = labels.has(index);
            const isSelected = selectedSet.has(index);
            const isSwap = active && event?.type === "swap";
            const x = padX + index * step;
            const label = labels.get(index);
            const fontSize = cellSize >= 60 ? 18 : cellSize >= 48 ? 15 : 13;
            return (
              <g
                key={String(index)}
                role={interactive ? "button" : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-pressed={interactive ? isSelected : undefined}
                aria-label={`Position ${String(index)}, value ${String(value)}${isSelected ? ", selected" : ""}`}
                onClick={interactive ? () => onSelect?.(index) : undefined}
                onKeyDown={
                  interactive
                    ? (keyEvent) => {
                        if (
                          keyEvent.key === "Enter" ||
                          keyEvent.key === " "
                        ) {
                          keyEvent.preventDefault();
                          onSelect?.(index);
                        }
                      }
                    : undefined
                }
                className={interactive ? "cursor-pointer" : undefined}
              >
                <rect
                  x={x}
                  y={y}
                  width={cellSize}
                  height={cellSize}
                  rx={8}
                  fill={active ? "var(--surface-3)" : "var(--surface-2)"}
                  stroke={active ? "var(--vermilion)" : "var(--ink)"}
                  strokeWidth={active || isSelected ? 2.5 : 1.25}
                  strokeDasharray={
                    isSelected && !active ? "5 3" : undefined
                  }
                />
                {active ? (
                  <circle
                    cx={x + cellSize - 8}
                    cy={y + 8}
                    r={isSwap ? 3.5 : 2.5}
                    fill={isSwap ? "var(--vermilion)" : "none"}
                    stroke="var(--vermilion)"
                    strokeWidth={1.5}
                  />
                ) : null}
                <text
                  x={x + cellSize / 2}
                  y={y + cellSize / 2 + fontSize * 0.35}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontWeight={active ? 600 : 500}
                  fontSize={fontSize}
                  fill="var(--ink)"
                >
                  {String(value)}
                </text>
                <text
                  x={x + cellSize / 2}
                  y={y + cellSize + 18}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontSize={11}
                  fill="var(--muted)"
                >
                  {String(index)}
                </text>
                {label !== undefined ? (
                  <text
                    x={x + cellSize / 2}
                    y={y - 10}
                    textAnchor="middle"
                    fontFamily="var(--font-mono)"
                    fontWeight={600}
                    fontSize={12}
                    fill="var(--vermilion)"
                  >
                    {isSwap ? `⇄ ${label}` : label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
