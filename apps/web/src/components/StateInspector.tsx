import { useState } from "react";
import type { TraceEvent, TraceState } from "@traceviz/core";
import { t } from "../i18n/en";
import { describeEvent, formatState } from "../lib/describe";
import { useLabStore } from "../store/useLabStore";
import { AnimatedTabs, type AnimatedTabItem } from "./ui/animated-tabs";
import { CardSpotlight } from "./ui/card-spotlight";
import { CodeBlock } from "./ui/code-block";

type InspectorTab = "before" | "after" | "changed";

const TABS: ReadonlyArray<AnimatedTabItem<InspectorTab>> = [
  { id: "before", label: t.before },
  { id: "after", label: t.after },
  { id: "changed", label: "Changed" },
];

function computeChangedKeys(
  before: TraceState | undefined,
  after: TraceState | undefined,
): Array<{ key: string; before: unknown; after: unknown }> {
  if (before === undefined || after === undefined) {
    return [];
  }
  const keys = new Set([
    ...Object.keys(before),
    ...Object.keys(after),
  ]) as Set<keyof TraceState>;
  const diffs: Array<{ key: string; before: unknown; after: unknown }> = [];
  for (const key of keys) {
    const bVal = before[key];
    const aVal = after[key];
    if (JSON.stringify(bVal) !== JSON.stringify(aVal)) {
      diffs.push({ key: String(key), before: bVal ?? null, after: aVal ?? null });
    }
  }
  return diffs;
}

export function StateInspector(): JSX.Element {
  const mode = useLabStore((state) => state.mode);
  const cursor = useLabStore((state) => state.cursor);
  const trace = useLabStore((state) => state.trace);
  const validated = useLabStore((state) => state.validated);
  const bugHunt = useLabStore((state) => state.bugHunt);
  const prediction = useLabStore((state) => state.prediction);
  const error = useLabStore((state) => state.error);
  const [tab, setTab] = useState<InspectorTab>("after");

  let before: TraceState | undefined;
  let after: TraceState | undefined;
  let event: TraceEvent | undefined;

  if (mode === "bug-hunt") {
    if (bugHunt !== null) {
      const index = Math.min(
        cursor,
        Math.max(0, bugHunt.frames.length - 1),
      );
      before = bugHunt.frames[index];
      after =
        cursor < bugHunt.targetSeq
          ? bugHunt.frames[cursor + 1]
          : undefined;
      event = bugHunt.trace.events[cursor];
    }
  } else if (validated !== null) {
    if (mode === "predict") {
      before = validated.frames[cursor];
      after =
        prediction === null
          ? undefined
          : validated.frames[cursor + 1];
      event = prediction?.expected;
    } else if (mode === "simulate") {
      before = validated.frames[cursor];
      after = undefined;
      event = undefined;
    } else {
      before = cursor > 0 ? validated.frames[cursor - 1] : undefined;
      after = validated.frames[cursor];
      event = cursor > 0 ? trace?.events[cursor - 1] : undefined;
    }
  }

  const changed = computeChangedKeys(before, after);
  const afterHidden =
    (mode === "predict" && prediction === null) || mode === "simulate";

  return (
    <section aria-label={t.stateInspector} className="p-4">
      <CardSpotlight className="p-4">
        <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            {t.stateInspector}
          </h2>
          {event !== undefined ? (
            <span className="font-mono text-[11px] tabular-nums text-muted">
              {t.line} {String(event.line)}
            </span>
          ) : null}
        </div>

        {error !== null ? (
          <p className="mb-3 border-l-2 border-vermilion pl-2 text-xs text-vermilion">
            {error}
          </p>
        ) : null}

        <div className="mb-3" aria-live="polite">
          <p className="text-[11px] uppercase tracking-wider text-muted">
            {t.event}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-ink">
            {event === undefined
              ? mode === "simulate"
                ? t.simulatePrompt
                : t.start
              : describeEvent(event)}
          </p>
        </div>

        <div className="mb-3">
          <AnimatedTabs
            items={TABS}
            activeId={tab}
            onSelect={setTab}
            layoutId="inspector-state-tab"
            ariaLabel="Inspector state view"
          />
        </div>

        {tab === "before" ? (
          <CodeBlock title={t.before} code={formatState(before)} />
        ) : tab === "after" ? (
          mode === "predict" && prediction === null ? (
            <p className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] p-3 text-xs text-muted">
              {t.hiddenUntilPrediction}
            </p>
          ) : mode === "simulate" ? (
            <p className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] p-3 text-xs text-muted">
              {t.makeMove}
            </p>
          ) : (
            <CodeBlock title={t.after} code={formatState(after)} />
          )
        ) : afterHidden ? (
          <p className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] p-3 text-xs text-muted">
            {mode === "predict" ? t.hiddenUntilPrediction : t.makeMove}
          </p>
        ) : changed.length === 0 ? (
          <p className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] p-3 text-xs text-muted">
            No state fields changed on this step.
          </p>
        ) : (
          <div className="max-h-52 space-y-2 overflow-y-auto">
            {changed.map((entry) => (
              <div
                key={entry.key}
                className="rounded-[var(--radius-control)] border border-vermilion/40 bg-[var(--surface-2)] p-2.5 font-mono text-xs"
              >
                <p className="mb-1 font-semibold text-vermilion">{entry.key}</p>
                <p className="text-muted">
                  - {JSON.stringify(entry.before)}
                </p>
                <p className="text-ink">+ {JSON.stringify(entry.after)}</p>
              </div>
            ))}
          </div>
        )}
      </CardSpotlight>
    </section>
  );
}
