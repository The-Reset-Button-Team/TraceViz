import { useState } from "react";
import type { TraceEvent } from "@traceviz/core";
import { t } from "../i18n/en";
import { cn } from "../lib/cn";
import {
  buildCompare,
  buildDequeue,
  buildEnqueue,
  buildPop,
  buildProbe,
  buildPush,
  buildSetVar,
  buildSwap,
  buildVisit,
  buildWrite,
  firstContainerId,
  parseContainerValue,
  parseScalar,
} from "../lib/simulate";
import { useLabStore } from "../store/useLabStore";

export function SimulatePanel(): JSX.Element | null {
  const mode = useLabStore((state) => state.mode);
  const trace = useLabStore((state) => state.trace);
  const validated = useLabStore((state) => state.validated);
  const cursor = useLabStore((state) => state.cursor);
  const selectedIndices = useLabStore(
    (state) => state.selectedIndices,
  );
  const simulateScore = useLabStore((state) => state.simulateScore);
  const lastMove = useLabStore((state) => state.lastMove);
  const performMove = useLabStore((state) => state.performMove);
  const setMode = useLabStore((state) => state.setMode);

  const [writeValue, setWriteValue] = useState("0");
  const [varName, setVarName] = useState("found");
  const [varValue, setVarValue] = useState("0");
  const [nodeValue, setNodeValue] = useState("");
  const [containerValue, setContainerValue] = useState("1");

  if (mode !== "simulate" || trace === null || validated === null) {
    return null;
  }

  if (cursor >= trace.events.length) {
    return (
      <div className="space-y-2" aria-live="polite">
        <p className="text-sm font-semibold">{t.completed}</p>
        <p className="font-mono text-xs text-muted">
          {t.score}: {String(simulateScore.correct)} /{" "}
          {String(simulateScore.total)} {t.attempts}
        </p>
        <button
          type="button"
          onClick={() => setMode("simulate")}
          className="rounded-[var(--radius-control)] border border-ink px-3 py-1 text-xs hover:bg-paper-raised"
        >
          {t.restart}
        </button>
      </div>
    );
  }

  const state = validated.frames[cursor];
  if (state === undefined) {
    return null;
  }

  const selectedPair: [number, number] | null =
    selectedIndices[0] !== undefined && selectedIndices[1] !== undefined
      ? [selectedIndices[0], selectedIndices[1]]
      : null;
  const selectedOne = selectedIndices[0];
  const writeNumber = Number(writeValue);
  const writeValid =
    writeValue.trim() !== "" && Number.isFinite(writeNumber);
  const queueId = firstContainerId(state.queues);
  const stackId = firstContainerId(state.stacks);

  const perform = (move: TraceEvent | null): void => {
    if (move !== null) {
      performMove(move);
    }
  };

  const btnCls =
    "min-h-[36px] rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-1.5 text-xs font-medium hover:border-ink hover:bg-[var(--surface-2)] disabled:opacity-40";

  return (
    <div className="space-y-3" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{t.simulatePrompt}</p>
        {simulateScore.total > 0 ? (
          <span className="rounded-[var(--radius-control)] border border-line bg-paper-raised px-2 py-0.5 font-mono text-[11px] text-ink">
            {t.score}: {String(simulateScore.correct)}/
            {String(simulateScore.total)}
          </span>
        ) : null}
      </div>

      {state.array !== undefined ? (
        <div className="space-y-2">
          <p className="text-xs text-muted">
            {t.selectCells}{" "}
            {selectedIndices.length === 0
              ? ""
              : `${t.selectedPositions}: ${selectedIndices.join(", ")}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={selectedPair === null}
              onClick={() =>
                selectedPair === null
                  ? undefined
                  : perform(
                      buildCompare(
                        state,
                        selectedPair[0],
                        selectedPair[1],
                      ),
                    )
              }
              className={btnCls}
            >
              {t.compareAction}
            </button>
            <button
              type="button"
              disabled={selectedPair === null}
              onClick={() =>
                selectedPair === null
                  ? undefined
                  : perform(
                      buildSwap(
                        state,
                        selectedPair[0],
                        selectedPair[1],
                      ),
                    )
              }
              className={btnCls}
            >
              {t.swapAction}
            </button>
            {state.target === undefined ? null : (
              <button
                type="button"
                disabled={selectedOne === undefined}
                onClick={() =>
                  selectedOne === undefined
                    ? undefined
                    : perform(buildProbe(state, selectedOne))
                }
                className={btnCls}
              >
                {t.probeAction}
              </button>
            )}
            <label className="flex items-center gap-1 text-xs text-muted">
              {t.valueLabel}
              <input
                type="number"
                value={writeValue}
                onChange={(event) => setWriteValue(event.target.value)}
                className="w-20 rounded-[var(--radius-control)] border border-line bg-paper px-1.5 py-1 font-mono text-ink"
              />
            </label>
            <button
              type="button"
              disabled={selectedOne === undefined || !writeValid}
              onClick={() =>
                selectedOne === undefined || !writeValid
                  ? undefined
                  : perform(
                      buildWrite(state, selectedOne, writeNumber),
                    )
              }
              className={btnCls}
            >
              {t.writeAction}
            </button>
          </div>

          {state.vars === undefined ? null : (
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex items-center gap-1 text-xs text-muted">
                {t.nameLabel}
                <input
                  value={varName}
                  onChange={(event) => setVarName(event.target.value)}
                  className="w-24 rounded-[var(--radius-control)] border border-line bg-paper px-1.5 py-1 font-mono text-ink"
                />
              </label>
              <label className="flex items-center gap-1 text-xs text-muted">
                {t.valueLabel}
                <input
                  value={varValue}
                  onChange={(event) => setVarValue(event.target.value)}
                  className="w-20 rounded-[var(--radius-control)] border border-line bg-paper px-1.5 py-1 font-mono text-ink"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  perform(
                    buildSetVar(
                      state,
                      varName,
                      parseScalar(varValue),
                    ),
                  )
                }
                className={btnCls}
              >
                {t.setVarAction}
              </button>
            </div>
          )}
        </div>
      ) : null}

      {state.nodes !== undefined ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex items-center gap-1 text-xs text-muted">
            {t.nameLabel}
            <input
              value={nodeValue}
              onChange={(event) => setNodeValue(event.target.value)}
              className="w-24 rounded-[var(--radius-control)] border border-line bg-paper px-1.5 py-1 font-mono text-ink"
            />
          </label>
          <button
            type="button"
            disabled={nodeValue.trim() === ""}
            onClick={() =>
              nodeValue.trim() === ""
                ? undefined
                : perform(buildVisit(nodeValue.trim()))
            }
            className={btnCls}
          >
            {t.visitAction}
          </button>
        </div>
      ) : null}

      {queueId === undefined && stackId === undefined ? null : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex items-center gap-1 text-xs text-muted">
            {t.valueLabel}
            <input
              value={containerValue}
              onChange={(event) => setContainerValue(event.target.value)}
              className="w-24 rounded-[var(--radius-control)] border border-line bg-paper px-1.5 py-1 font-mono text-ink"
            />
          </label>
          {queueId === undefined ? null : (
            <>
              <button
                type="button"
                onClick={() =>
                  perform(
                    buildEnqueue(
                      queueId,
                      parseContainerValue(containerValue),
                    ),
                  )
                }
                className={btnCls}
              >
                {t.enqueueAction}
              </button>
              <button
                type="button"
                disabled={(state.queues?.[queueId]?.length ?? 0) === 0}
                onClick={() => perform(buildDequeue(state, queueId))}
                className={btnCls}
              >
                {t.dequeueAction}
              </button>
            </>
          )}
          {stackId === undefined ? null : (
            <>
              <button
                type="button"
                onClick={() =>
                  perform(
                    buildPush(
                      stackId,
                      parseContainerValue(containerValue),
                    ),
                  )
                }
                className={btnCls}
              >
                {t.pushAction}
              </button>
              <button
                type="button"
                disabled={(state.stacks?.[stackId]?.length ?? 0) === 0}
                onClick={() => perform(buildPop(state, stackId))}
                className={btnCls}
              >
                {t.popAction}
              </button>
            </>
          )}
        </div>
      )}

      {lastMove === null ? null : (
        <p
          className={cn(
            "flex items-center gap-1.5 border-l-2 pl-2 text-xs",
            lastMove.exact
              ? "border-ink text-ink"
              : "border-vermilion text-vermilion",
          )}
          role="status"
        >
          <span aria-hidden="true" className="font-mono font-bold">
            {lastMove.exact ? "[OK]" : "[!]"}
          </span>
          <span>{lastMove.message}</span>
        </p>
      )}
    </div>
  );
}
