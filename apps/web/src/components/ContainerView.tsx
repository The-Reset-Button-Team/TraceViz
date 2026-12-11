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
    <div className="flex flex-wrap items-start justify-center gap-6">
      {queues.map(([id, values]) => {
        const width = Math.max(240, values.length * 52 + 24);
        return (
          <div key={`queue-${id}`} className="text-center">
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Queue {id}
            </h3>
            <svg
              width={width}
              height={76}
              role="img"
              aria-label={`Queue ${id} with ${String(values.length)} values`}
              className="mx-auto block"
            >
              <title>Queue {id}</title>
              <line
                x1={12}
                y1={56}
                x2={width - 12}
                y2={56}
                stroke="var(--line)"
                strokeWidth={1}
              />
              {values.map((value, index) => {
                const x = 12 + index * 52;
                const active = isActive("queue", id, value, event);
                return (
                  <g key={`${id}-${String(index)}`}>
                    <rect
                      x={x}
                      y={16}
                      width={44}
                      height={36}
                      rx={6}
                      fill={active ? "var(--surface-3)" : "var(--surface-2)"}
                      stroke={active ? "var(--vermilion)" : "var(--ink)"}
                      strokeWidth={active ? 2.5 : 1.25}
                    />
                    <text
                      x={x + 22}
                      y={39}
                      textAnchor="middle"
                      fontFamily="var(--font-mono)"
                      fontSize={13}
                      fill="var(--ink)"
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
        const height = Math.max(120, values.length * 36 + 32);
        return (
          <div key={`stack-${id}`} className="text-center">
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Stack {id}
            </h3>
            <svg
              width={240}
              height={height}
              role="img"
              aria-label={`Stack ${id} with ${String(values.length)} values`}
              className="mx-auto block"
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
                const y = height - 52 - index * 36;
                const active = isActive("stack", id, value, event);
                return (
                  <g key={`${id}-${String(index)}`}>
                    <rect
                      x={76}
                      y={y}
                      width={88}
                      height={32}
                      rx={6}
                      fill={active ? "var(--surface-3)" : "var(--surface-2)"}
                      stroke={active ? "var(--vermilion)" : "var(--ink)"}
                      strokeWidth={active ? 2.5 : 1.25}
                    />
                    <text
                      x={120}
                      y={y + 21}
                      textAnchor="middle"
                      fontFamily="var(--font-mono)"
                      fontSize={13}
                      fill="var(--ink)"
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
