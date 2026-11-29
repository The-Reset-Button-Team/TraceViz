import { useState } from "react";
import type { TraceEvent } from "@traceviz/core";
import { t } from "../i18n/en";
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
        <p className="text-xs text-muted">
          {t.score}: {String(simulateScore.correct)} /{" "}
          {String(simulateScore.total)} {t.attempts}
        </p>
        <button
          type="button"
          onClick={() => setMode("simulate")}
          className="border border-ink px-3 py-1 text-xs"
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

  return (
    <div className="space-y-3" aria-live="polite">
      <p className="text-sm font-semibold">{t.simulatePrompt}</p>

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
              className="border border-line px-3 py-1 text-xs disabled:opacity-40"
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
              className="border border-line px-3 py-1 text-xs disabled:opacity-40"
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
                className="border border-line px-3 py-1 text-xs disabled:opacity-40"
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
                className="w-20 border border-line bg-paper px-1 py-1 font-mono text-ink"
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
              className="border border-line px-3 py-1 text-xs disabled:opacity-40"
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
                  className="w-24 border border-line bg-paper px-1 py-1 font-mono text-ink"
                />
              </label>
              <label className="flex items-center gap-1 text-xs text-muted">
                {t.valueLabel}
                <input
                  value={varValue}
                  onChange={(event) => setVarValue(event.target.value)}
                  className="w-20 border border-line bg-paper px-1 py-1 font-mono text-ink"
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
                className="border border-line px-3 py-1 text-xs"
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
              className="w-24 border border-line bg-paper px-1 py-1 font-mono text-ink"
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
            className="border border-line px-3 py-1 text-xs disabled:opacity-40"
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
              className="w-24 border border-line bg-paper px-1 py-1 font-mono text-ink"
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
                className="border border-line px-3 py-1 text-xs"
              >
                {t.enqueueAction}
              </button>
              <button
                type="button"
                disabled={(state.queues?.[queueId]?.length ?? 0) === 0}
                onClick={() => perform(buildDequeue(state, queueId))}
                className="border border-line px-3 py-1 text-xs disabled:opacity-40"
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
                className="border border-line px-3 py-1 text-xs"
              >
                {t.pushAction}
              </button>
              <button
                type="button"
                disabled={(state.stacks?.[stackId]?.length ?? 0) === 0}
                onClick={() => perform(buildPop(state, stackId))}
                className="border border-line px-3 py-1 text-xs disabled:opacity-40"
              >
                {t.popAction}
              </button>
            </>
          )}
        </div>
      )}

      {lastMove === null ? null : (
        <p
          className={`border-l-2 pl-2 text-xs ${
            lastMove.exact
              ? "border-ink text-ink"
              : "border-vermilion text-vermilion"
          }`}
          role="status"
        >
          {lastMove.message}
        </p>
      )}
    </div>
  );
}
