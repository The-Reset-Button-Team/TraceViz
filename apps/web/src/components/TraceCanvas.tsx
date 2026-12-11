import { ALGORITHM_REGISTRY } from "@traceviz/algos";
import type { TraceEvent, TraceState } from "@traceviz/core";
import { t } from "../i18n/en";
import { formatState } from "../lib/describe";
import { useLabStore } from "../store/useLabStore";
import { ArrayView } from "./ArrayView";
import { ContainerView } from "./ContainerView";
import { ErrorPanel } from "./ErrorPanel";
import { GraphView } from "./GraphView";
import { GridBackground } from "./ui/grid-background";
import { MultiStepLoader } from "./ui/multi-step-loader";

export function TraceCanvas(): JSX.Element {
  const algorithmId = useLabStore((state) => state.algorithmId);
  const mode = useLabStore((state) => state.mode);
  const cursor = useLabStore((state) => state.cursor);
  const error = useLabStore((state) => state.error);
  const validating = useLabStore((state) => state.validating);
  const trace = useLabStore((state) => state.trace);
  const validated = useLabStore((state) => state.validated);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const prediction = useLabStore((state) => state.prediction);
  const selectedIndices = useLabStore((state) => state.selectedIndices);
  const toggleIndex = useLabStore((state) => state.toggleIndex);

  const algorithm = ALGORITHM_REGISTRY[algorithmId];

  if (validating) {
    return (
      <div className="space-y-4">
        <MultiStepLoader loading={validating} activeStage="replay" />
        <div
          aria-hidden="true"
          className="grid grid-cols-1 gap-3 md:grid-cols-3"
        >
          <div className="h-24 rounded-[var(--radius-plate)] border border-line bg-paper-raised/60" />
          <div className="h-24 rounded-[var(--radius-plate)] border border-line bg-paper-raised/60" />
          <div className="h-24 rounded-[var(--radius-plate)] border border-line bg-paper-raised/60" />
        </div>
      </div>
    );
  }

  let state: TraceState | undefined;
  let event: TraceEvent | undefined;

  if (mode === "bug-hunt") {
    if (bugHunt !== null) {
      const index = Math.min(
        cursor,
        Math.max(0, bugHunt.frames.length - 1),
      );
      state = bugHunt.frames[index];
      event = bugHunt.trace.events[cursor];
    }
  } else {
    state = validated?.frames[cursor];
    event =
      mode === "predict"
        ? (prediction?.expected ??
          (cursor > 0 ? trace?.events[cursor - 1] : undefined))
        : cursor > 0
          ? trace?.events[cursor - 1]
          : undefined;
  }

  if (error !== null || (mode !== "bug-hunt" && validated === null)) {
    return <ErrorPanel message={error ?? t.noVerifiedState} />;
  }

  if (state === undefined) {
    return <p className="text-sm text-muted">{t.noVerifiedState}</p>;
  }

  const total =
    mode === "bug-hunt"
      ? (bugHunt?.frames.length ?? 1) - 1
      : (trace?.events.length ?? 0);

  return (
    <GridBackground
      variant="dots"
      className="rounded-[var(--radius-plate)] border border-line bg-paper p-4"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-xs text-muted">
          <span className="font-semibold text-ink">{algorithm.title}</span>
          <span className="rounded-[var(--radius-control)] border border-line bg-paper-raised px-2 py-0.5 font-mono tabular-nums text-ink">
            {t.frame} {String(Math.min(cursor, total))} / {String(total)}
          </span>
        </div>

        {mode === "bug-hunt" &&
        bugHunt !== null &&
        cursor > bugHunt.frames.length - 1 ? (
          <p className="border-l-2 border-vermilion pl-2 text-xs text-vermilion">
            {t.replayUnavailable}
          </p>
        ) : null}

        {state.array !== undefined ? (
          <ArrayView
            state={state}
            event={event}
            interactive={mode === "simulate"}
            selected={selectedIndices}
            onSelect={toggleIndex}
          />
        ) : state.nodes !== undefined ? (
          <div className="space-y-4">
            <GraphView state={state} event={event} />
            <ContainerView state={state} event={event} />
          </div>
        ) : state.queues !== undefined || state.stacks !== undefined ? (
          <ContainerView state={state} event={event} />
        ) : (
          <pre className="overflow-auto border border-line p-3 font-mono text-xs">
            {formatState(state)}
          </pre>
        )}
      </div>
    </GridBackground>
  );
}
