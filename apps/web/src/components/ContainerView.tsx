import type { TraceEvent, TraceState } from "@traceviz/core";
import { activeContainer } from "../lib/describe";

type Props = {
  state: TraceState;
  event: TraceEvent | undefined;
};

function isActive(
  kind: "queue" | "stack",
  id: string,
  value: string | number,
  event: TraceEvent | undefined,
): boolean {
  const active = activeContainer(event);
  return (
    active !== undefined &&
    active.kind === kind &&
    active.id === id &&
    active.value === value
  );
}

export function ContainerView({ state, event }: Props): JSX.Element | null {
  const queues = Object.entries(state.queues ?? {});
  const stacks = Object.entries(state.stacks ?? {});

  if (queues.length === 0 && stacks.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {queues.map(([id, values]) => {
        const width = Math.max(240, values.length * 48 + 24);
        return (
          <div key={`queue-${id}`}>
            <h3 className="mb-1 text-xs font-semibold text-muted">
              Queue {id}
            </h3>
            <svg
              width={width}
              height={80}
              role="img"
              aria-label={`Queue ${id} with ${String(values.length)} values`}
            >
              <title>Queue {id}</title>
              <line
                x1={12}
                y1={54}
                x2={width - 12}
                y2={54}
                stroke="var(--line)"
                strokeWidth={1}
              />
              {values.map((value, index) => {
                const x = 12 + index * 48;
                const active = isActive("queue", id, value, event);
                return (
                  <g key={`${id}-${String(index)}`}>
                    <rect
                      x={x}
                      y={20}
                      width={40}
                      height={34}
                      fill="var(--paper-raised)"
                      stroke={active ? "var(--vermilion)" : "var(--ink)"}
                      strokeWidth={active ? 3 : 1.5}
                    />
                    <text
                      x={x + 20}
                      y={42}
                      textAnchor="middle"
                      fontFamily="ui-monospace, monospace"
                      fontSize={12}
                    >
                      {String(value)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })}

      {stacks.map(([id, values]) => {
        const height = Math.max(120, values.length * 34 + 32);
        return (
          <div key={`stack-${id}`}>
            <h3 className="mb-1 text-xs font-semibold text-muted">
              Stack {id}
            </h3>
            <svg
              width={240}
              height={height}
              role="img"
              aria-label={`Stack ${id} with ${String(values.length)} values`}
            >
              <title>Stack {id}</title>
              <line
                x1={40}
                y1={height - 16}
                x2={200}
                y2={height - 16}
                stroke="var(--line)"
                strokeWidth={1}
              />
              {values.map((value, index) => {
                const y = height - 50 - index * 34;
                const active = isActive("stack", id, value, event);
                return (
                  <g key={`${id}-${String(index)}`}>
                    <rect
                      x={80}
                      y={y}
                      width={80}
                      height={30}
                      fill="var(--paper-raised)"
                      stroke={active ? "var(--vermilion)" : "var(--ink)"}
                      strokeWidth={active ? 3 : 1.5}
                    />
                    <text
                      x={120}
                      y={y + 20}
                      textAnchor="middle"
                      fontFamily="ui-monospace, monospace"
                      fontSize={12}
                    >
                      {String(value)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })}
    </div>
  );
}
