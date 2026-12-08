import * as React from "react";
import { Badge } from "../primitives/Badge";
import { Label } from "../primitives/Label";
import { Node } from "../primitives/Node";
import type { Tone } from "../primitives/types";
import { dataColor } from "../tokens";
import type { Layout } from "./layout";
import type { TransactionOpView, TransactionsScene } from "./types";

export type TransactionsProps = {
  scene: TransactionsScene;
  layout: Layout;
  reducedMotion?: boolean | undefined;
};

function opText(op: TransactionOpView): string {
  const variable =
    op.variable === null ? "" : op.variable === 0 ? "x" : op.variable === 1 ? "y" : `v${String(op.variable)}`;
  if (op.op === "read") return `r ${variable}`;
  if (op.op === "write") return `w ${variable}`;
  if (op.op === "lock") return `lock ${variable}`;
  if (op.op === "unlock") return `unlock ${variable}`;
  return op.op;
}

function shortOpText(op: TransactionOpView): string {
  const variable =
    op.variable === null ? "" : op.variable === 0 ? "x" : op.variable === 1 ? "y" : String(op.variable);
  if (op.op === "read") return `r${variable}`;
  if (op.op === "write") return `w${variable}`;
  if (op.op === "lock") return `L${variable}`;
  if (op.op === "unlock") return `U${variable}`;
  return op.op === "commit" ? "C" : "B";
}

function statusTone(status: string): Tone {
  if (status === "committed") return "success";
  if (status === "active") return "accent";
  return "neutral";
}

/**
 * Two transaction actors, the shared variables they touch, the interleaved
 * schedule and the conflict/serializability verdict. Colour is identity (which
 * transaction); labels carry the meaning.
 */
function TransactionsImpl(props: TransactionsProps): React.ReactElement {
  const { scene, layout, reducedMotion } = props;
  const x0 = layout.origin.x + 16;
  const width = layout.width - 32;
  const y0 = layout.origin.y + 8;
  const variableY = y0 + 34;
  const row1 = y0 + 82;
  const row2 = y0 + 128;
  const scheduleY = y0 + 190;
  const conflictY = scheduleY + 44;
  const lastIndex = scene.schedule.length - 1;

  return (
    <g data-template="Transactions">
      <Label
        id="txn:title"
        x={x0}
        y={y0}
        text="Shared variables"
        anchor="start"
        mono
        fontSize={14}
      />
      {scene.serializable ? (
        <Badge
          id="txn:serializable"
          x={x0 + width - 52}
          y={y0}
          text="Serializable"
          tone="success"
        />
      ) : (
        <Badge
          id="txn:conflict"
          x={x0 + width - 58}
          y={y0}
          text="Conflict cycle"
          tone="danger"
        />
      )}
      {scene.variables.map((variable) => {
        const x = x0 + 8 + variable.index * 104;
        return (
          <g key={`var:${variable.index}`}>
            <Node
              id={`txn:var:${variable.index}`}
              x={x + 40}
              y={variableY}
              value={`${variable.name}=${variable.value}`}
              shape="box"
              width={78}
              height={30}
              state={variable.lockedBy === null ? "idle" : "active"}
              reducedMotion={reducedMotion}
              ariaLabel={`Shared variable ${variable.name} equals ${variable.value}`}
            />
            {variable.lockedBy === null ? null : (
              <Badge
                id={`txn:lock:${variable.index}`}
                x={x + 44}
                y={variableY + 26}
                text={`locked by T${variable.lockedBy}`}
                tone="accent"
              />
            )}
          </g>
        );
      })}

      {scene.transactions.map((txn, index) => {
        const y = index % 2 === 0 ? row1 : row2;
        const ops = scene.schedule.filter((op) => op.txn === txn.id);
        const color = dataColor(txn.id - 1);
        return (
          <g key={`txn:${txn.id}`}>
            <Node
              id={`txn:actor:${txn.id}`}
              x={x0 + 22}
              y={y}
              value={`T${txn.id}`}
              shape="box"
              width={40}
              height={26}
              state={
                scene.active === txn.id
                  ? "active"
                  : scene.active === null
                    ? "idle"
                    : "dimmed"
              }
              color={color}
              reducedMotion={reducedMotion}
              ariaLabel={`Transaction ${txn.id}`}
            />
            <Badge
              id={`txn:status:${txn.id}`}
              x={x0 + 78}
              y={y}
              text={txn.status}
              tone={statusTone(txn.status)}
            />
            <Label
              id={`txn:counts:${txn.id}`}
              x={x0 + 122}
              y={y}
              text={`r${txn.reads} w${txn.writes}`}
              anchor="start"
              mono
              fontSize={12}
            />
            {ops.map((op, opIndex) => {
              const chipX = x0 + 170 + opIndex * 64;
              const isLast =
                opIndex === ops.length - 1 &&
                lastIndex >= 0 &&
                scene.schedule[lastIndex]?.txn === txn.id &&
                scene.schedule[lastIndex]?.op === op.op &&
                scene.schedule[lastIndex]?.variable === op.variable;
              return (
                <Node
                  key={`${txn.id}:${opIndex}:${op.op}:${String(op.variable)}`}
                  id={`txn:op:${txn.id}:${opIndex}`}
                  x={chipX}
                  y={y}
                  value={opText(op)}
                  shape="box"
                  width={58}
                  height={22}
                  state={
                    isLast
                      ? "active"
                      : scene.active === null || scene.active === txn.id
                        ? "idle"
                        : "dimmed"
                  }
                  color={color}
                  reducedMotion={reducedMotion}
                  ariaLabel={`Transaction ${txn.id} ${opText(op)}`}
                />
              );
            })}
          </g>
        );
      })}

      <Label
        id="txn:schedule-title"
        x={x0}
        y={scheduleY - 16}
        text="Interleaved schedule"
        anchor="start"
        mono
        fontSize={14}
      />
      {scene.schedule.length === 0 ? (
        <Label
          id="txn:schedule-empty"
          x={x0 + width / 2}
          y={scheduleY + 10}
          text="no operations yet"
        />
      ) : (
        scene.schedule.map((op, index) => (
          <Node
            key={`sched:${index}`}
            id={`txn:sched:${index}`}
            x={x0 + 20 + index * 38}
            y={scheduleY + 10}
            value={shortOpText(op)}
            shape="box"
            width={32}
            height={22}
            state={
              index === lastIndex
                ? "active"
                : scene.active !== null && op.txn !== scene.active
                  ? "dimmed"
                  : "idle"
            }
            color={dataColor(op.txn - 1)}
            reducedMotion={reducedMotion}
            ariaLabel={`Operation ${index + 1}: transaction ${op.txn} ${opText(op)}`}
          />
        ))
      )}
      {scene.conflicts.length === 0 ? (
        <Label
          id="txn:conflicts-none"
          x={x0}
          y={conflictY}
          text="conflict graph has no cycle"
          anchor="start"
          mono
          tone="success"
          fontSize={12}
        />
      ) : (
        <Label
          id="txn:conflicts"
          x={x0}
          y={conflictY}
          text={`conflicts: ${scene.conflicts
            .slice(0, 3)
            .map(
              (conflict) =>
                `T${conflict.from}→T${conflict.to} ${
                  conflict.variable === 0 ? "x" : "y"
                }`,
            )
            .join("  ")}`}
          anchor="start"
          mono
          tone="danger"
          fontSize={12}
        />
      )}
    </g>
  );
}

export const Transactions = React.memo(TransactionsImpl);
