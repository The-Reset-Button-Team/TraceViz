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
  const width = Math.max(320, array.length * 64 + 40);
  const height = 190;
  const vars = Object.entries(state.vars ?? {});

  if (array.length === 0) {
    return (
      <p className="font-mono text-sm text-muted">Empty array.</p>
    );
  }

  return (
    <div className="space-y-3">
      {state.target !== undefined || vars.length > 0 ? (
        <div className="flex flex-wrap gap-2 text-xs">
          {state.target !== undefined ? (
            <span className="border border-line px-2 py-1 font-mono">
              target = {String(state.target)}
            </span>
          ) : null}
          {vars.map(([name, value]) => (
            <span
              key={name}
              className="border border-line px-2 py-1 font-mono"
            >
              {name} = {displayScalar(value)}
            </span>
          ))}
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Array of ${String(array.length)} values`}
          className="block"
        >
          <title>Array values and indices</title>
          {array.map((value, index) => {
            const active = labels.has(index);
            const isSelected = selectedSet.has(index);
            const x = 20 + index * 64;
            const y = 60;
            const label = labels.get(index);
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
                  width={48}
                  height={48}
                  fill="var(--paper-raised)"
                  stroke={active ? "var(--vermilion)" : "var(--ink)"}
                  strokeWidth={active ? 3 : isSelected ? 3 : 1.5}
                  strokeDasharray={
                    isSelected && !active ? "5 2" : undefined
                  }
                />
                <text
                  x={x + 24}
                  y={y + 30}
                  textAnchor="middle"
                  fontFamily="ui-monospace, monospace"
                  fontSize={15}
                  fill="var(--ink)"
                >
                  {String(value)}
                </text>
                <text
                  x={x + 24}
                  y={y + 66}
                  textAnchor="middle"
                  fontFamily="ui-monospace, monospace"
                  fontSize={11}
                  fill="var(--muted)"
                >
                  {String(index)}
                </text>
                {label !== undefined ? (
                  <text
                    x={x + 24}
                    y={y - 8}
                    textAnchor="middle"
                    fontFamily="ui-monospace, monospace"
                    fontSize={11}
                    fill="var(--vermilion)"
                  >
                    {label}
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
