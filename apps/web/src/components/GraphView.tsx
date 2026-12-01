import type { TraceEvent, TraceState } from "@traceviz/core";
import { activeNode } from "../lib/describe";

type Props = {
  state: TraceState;
  event: TraceEvent | undefined;
};

type Point = { x: number; y: number };

function positionOnCircle(index: number, count: number): Point {
  const center = { x: 340, y: 180 };
  if (count <= 1) {
    return center;
  }
  const radius = Math.min(150, 60 + count * 8);
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
  return {
    x: center.x + radius * Math.cos(angle),
    y: center.y + radius * Math.sin(angle),
  };
}

function trim(
  from: Point,
  to: Point,
  distance: number,
): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return {
    x: from.x + (dx / length) * distance,
    y: from.y + (dy / length) * distance,
  };
}

export function GraphView({ state, event }: Props): JSX.Element {
  const nodes = state.nodes ?? [];
  const edges = state.edges ?? [];
  const visited = new Set(state.visited ?? []);
  const current = activeNode(event);

  if (nodes.length === 0) {
    return <p className="text-sm text-muted">Empty graph.</p>;
  }

  const positions = new Map<string, Point>(
    nodes.map((node, index) => [
      node,
      positionOnCircle(index, nodes.length),
    ]),
  );

  return (
    <div className="overflow-x-auto">
      <svg
        width={680}
        height={360}
        role="img"
        aria-label={`Graph with ${String(nodes.length)} nodes and ${String(edges.length)} edges`}
        className="block"
      >
        <title>Graph nodes and traversed state</title>
        <defs>
          <marker
            id="graph-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink)" />
          </marker>
        </defs>

        {edges.map((edge) => {
          const source = positions.get(edge.source);
          const target = positions.get(edge.target);
          if (source === undefined || target === undefined) {
            return null;
          }
          if (edge.source === edge.target) {
            return (
              <circle
                key={edge.edgeId}
                cx={source.x}
                cy={source.y - 28}
                r={9}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={1.5}
              />
            );
          }
          const start = trim(source, target, 22);
          const end = trim(target, source, 28);
          return (
            <line
              key={edge.edgeId}
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              stroke="var(--ink)"
              strokeWidth={1.5}
              markerEnd="url(#graph-arrow)"
            />
          );
        })}

        {nodes.map((node) => {
          const point = positions.get(node);
          if (point === undefined) {
            return null;
          }
          const isVisited = visited.has(node);
          const isCurrent = current === node;
          return (
            <g key={node}>
              {isVisited ? (
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={24}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth={1}
                />
              ) : null}
              <circle
                cx={point.x}
                cy={point.y}
                r={20}
                fill={isVisited ? "var(--ink)" : "var(--paper)"}
                stroke={isCurrent ? "var(--vermilion)" : "var(--ink)"}
                strokeWidth={isCurrent ? 3 : 1.5}
              />
              <text
                x={point.x}
                y={point.y + 4}
                textAnchor="middle"
                fontFamily="ui-monospace, monospace"
                fontSize={11}
                fill={isVisited ? "var(--paper)" : "var(--ink)"}
              >
                {node.length > 6 ? `${node.slice(0, 5)}.` : node}
              </text>
              <title>{isVisited ? `${node} (visited)` : node}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
