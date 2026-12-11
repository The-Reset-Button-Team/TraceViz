import type { ReactElement } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { AlertTriangle, Check } from "lucide-react";
import { stateAt } from "../vta";
import type { State, ValidationResult } from "../vta/types";
import type { PackTemplate } from "../packs";
import {
  currentRun,
  divergenceSeq,
  eventForCursor,
  isRootRun,
  labelForRun,
  runsInOrder,
  splitSeq,
  type Session,
} from "./run-session";
import { TrustBadge, trustLabelText } from "./ui";

export type InspectorProps = {
  readonly session: Session;
  readonly cursor: number;
  readonly onSelectRun: (runId: string) => void;
};

function preview(value: unknown): string {
  if (value === undefined) {
    return "undefined";
  }
  if (value === null || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "string") {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Only semantic state for the current pack template. Alias keys (`arr`,
 * `queues`, `nextId`) and the second copy of duplicated graph data are hidden
 * so the inspector shows one honest row per concept.
 */
const TEMPLATE_STATE_KEYS: Readonly<Record<PackTemplate, readonly string[]>> = {
  ArrayRow: ["array", "target", "low", "high", "mid", "found", "sorted", "active"],
  LinkedList: ["nodes", "head"],
  StackQueue: ["stack", "queue"],
  Graph: ["graph", "adjacency", "queue", "visited"],
  Scheduler: ["time", "quantum", "quantumLeft", "ready", "current", "completed"],
  Paging: ["frames", "cursor", "hits", "faults", "lastPage", "evicted"],
  BTree: ["root", "visited", "foundKey", "lastInserted", "lastSplit"],
  Transactions: ["active", "variables", "locks"],
};

const GRAPH_ALIASES = new Set(["graph", "adjacency"]);

function stateRows(
  state: State,
  template: PackTemplate,
): Array<{ key: string; value: string }> {
  const rows: Array<{ key: string; value: string }> = [];
  let graphSeen = false;
  for (const key of TEMPLATE_STATE_KEYS[template]) {
    if (!(key in state)) {
      continue;
    }
    // `graph` and `adjacency` carry the same structure; show one.
    if (GRAPH_ALIASES.has(key)) {
      if (graphSeen) {
        continue;
      }
      graphSeen = true;
    }
    const text = preview(state[key]);
    rows.push({
      key,
      value: text.length > 320 ? `${text.slice(0, 319)}…` : text,
    });
  }
  return rows;
}

function ValidationLine(props: {
  readonly title: string;
  readonly validation: ValidationResult;
}): ReactElement {
  const { title, validation } = props;
  return (
    <div className="proof-line" data-ok={validation.ok}>
      {validation.ok ? (
        <Check size={14} strokeWidth={1.5} aria-hidden />
      ) : (
        <AlertTriangle size={14} strokeWidth={1.5} aria-hidden />
      )}
      <span>
        {title}: {validation.ok ? "replay verified" : `${validation.stage}: ${validation.message}`}
      </span>
    </div>
  );
}

export function Inspector(props: InspectorProps): ReactElement {
  const { session, cursor, onSelectRun } = props;
  const run = currentRun(session);
  const state = stateAt(run, cursor);
  const current = eventForCursor(session, cursor);
  const rows = stateRows(state, session.pack.template);
  const zeroEvidence =
    session.source === session.program.source
      ? "Reference code, edited input"
      : "Not checked";
  const split = splitSeq(session);
  const divergence = divergenceSeq(session);

  return (
    <Tabs.Root defaultValue="state" className="inspector-body">
      <Tabs.List className="tabs-list" aria-label="Inspector views">
        <Tabs.Trigger className="tab-trigger" value="state">
          State
        </Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="event">
          Event
        </Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="proof">
          Proof
        </Tabs.Trigger>
        <Tabs.Trigger className="tab-trigger" value="runs">
          Runs
        </Tabs.Trigger>
      </Tabs.List>

      <Tabs.Content value="state">
        <div className="inspector-section">
          <h2 className="inspector-section-title">Replay state</h2>
          <div className="kv">
            {rows.map((row) => (
              <div key={row.key} style={{ display: "contents" }}>
                <span className="kv-key">{row.key}</span>
                <span className="kv-value">{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </Tabs.Content>

      <Tabs.Content value="event">
        <div className="inspector-section">
          <h2 className="inspector-section-title">Current event</h2>
          {current === null ? (
            <p className="empty-state">No event at step {cursor}.</p>
          ) : (
            <>
              <div className="kv">
                <span className="kv-key">type</span>
                <span className="kv-value">{current.event.type}</span>
                <span className="kv-key">seq</span>
                <span className="kv-value">{current.event.seq}</span>
                <span className="kv-key">line</span>
                <span className="kv-value">
                  {current.event.source_ref?.line ?? "unavailable"}
                </span>
                <span className="kv-key">lane</span>
                <span className="kv-value">{current.lane}</span>
              </div>
              <div className="inspector-section" style={{ marginTop: "var(--space-3)" }}>
                <h2 className="inspector-section-title">Payload</h2>
                <pre className="code-block">
                  {JSON.stringify(current.event.payload, null, 2)}
                </pre>
              </div>
            </>
          )}
        </div>
      </Tabs.Content>

      <Tabs.Content value="proof">
        <div className="inspector-section">
          <h2 className="inspector-section-title">Trust</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <TrustBadge label={session.label} zeroEvidence={zeroEvidence} />
            <TrustBadge label={session.baselineLabel} />
          </div>
        </div>

        <div className="inspector-section">
          <h2 className="inspector-section-title">Replay</h2>
          <ValidationLine title="Challenger" validation={session.validation} />
          <ValidationLine title="Baseline" validation={session.baselineValidation} />
        </div>

        <div className="inspector-section">
          <h2 className="inspector-section-title">Run</h2>
          <div className="kv">
            <span className="kv-key">status</span>
            <span className="kv-value">{run.status}</span>
            <span className="kv-key">events</span>
            <span className="kv-value">{run.events.length}</span>
            <span className="kv-key">program</span>
            <span className="kv-value">{run.algo}</span>
            <span className="kv-key">split</span>
            <span className="kv-value">
              {split === null ? "not forked" : `step ${split + 1}`}
            </span>
            <span className="kv-key">divergence</span>
            <span className="kv-value">
              {divergence === null ? "lanes identical" : `step ${divergence + 1}`}
            </span>
          </div>
        </div>

        {session.checks === null ? null : (
          <div className="inspector-section">
            <h2 className="inspector-section-title">Checks</h2>
            <div className="kv">
              <span className="kv-key">inputs</span>
              <span className="kv-value">
                {session.checks.ok
                  ? `${session.checks.passes} of ${session.checks.total}`
                  : `${session.checks.passes} of ${session.checks.total}, failed at seed ${session.checks.seed}`}
              </span>
              <span className="kv-key">failure</span>
              <span className="kv-value">
                {session.checks.ok
                  ? "none"
                  : `${session.checks.error.code} at step ${session.checks.error.seq ?? 0}`}
              </span>
            </div>
          </div>
        )}

        {session.failure === null ? null : (
          <div className="inspector-section">
            <h2 className="inspector-section-title">Failure</h2>
            <p className="divergence-line">{session.failure.sentence}</p>
          </div>
        )}
      </Tabs.Content>

      <Tabs.Content value="runs">
        <div className="inspector-section">
          <h2 className="inspector-section-title">Live runs</h2>
          <div className="run-list">
            {runsInOrder(session).map((candidate) => {
              const isCurrent = candidate.id === run.id;
              const root = isRootRun(session, candidate);
              const parent = candidate.parent;
              return (
                <button
                  key={candidate.id}
                  type="button"
                  className="run-item"
                  data-current={isCurrent}
                  onClick={() => onSelectRun(candidate.id)}
                >
                  <span className="run-item-head">
                    <span>{root ? "Reference root" : "Branch"}</span>
                    <span className="run-meta">
                      {candidate.events.length} events
                    </span>
                  </span>
                  <span className="run-meta">
                    {parent === undefined
                      ? "no parent"
                      : `forked at step ${parent.seq + 1}`}
                  </span>
                  <span className="run-meta">
                    {trustLabelText(
                      labelForRun(candidate, session.program, session.pack),
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="empty-state" style={{ marginTop: "var(--space-2)" }}>
            The trunk does not count as a branch. Up to four live branches are kept;
            the oldest unpinned leaf is pruned first.
          </p>
        </div>
      </Tabs.Content>
    </Tabs.Root>
  );
}
