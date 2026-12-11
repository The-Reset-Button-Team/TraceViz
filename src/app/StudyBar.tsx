import type { ReactElement } from "react";
import { isConsented } from "../study/consent";
import { hasEvent, isPhaseComplete } from "../study/log";
import type { StudyState } from "../study/types";
import { Button } from "./ui";
import "../study/study.css";

export type StudyBarProps = {
  readonly state: StudyState;
  readonly onOpen: () => void;
  readonly onExport?: ((format: "json" | "csv") => void) | undefined;
  readonly onReset?: (() => void) | undefined;
  readonly className?: string | undefined;
};

/**
 * Compact study status bar. Never shows the assigned arm label; it only says
 * how far the learner is through consent, tests and the activity.
 */
export function StudyBar(props: StudyBarProps): ReactElement {
  const { state, onOpen, onExport, onReset, className } = props;
  const steps = [
    { label: "Consent", done: isConsented(state.consent) },
    { label: "First test", done: isPhaseComplete(state, "pre") },
    { label: "Activity", done: hasEvent(state, "arm_exposed") },
    { label: "Second test", done: isPhaseComplete(state, "post") },
    { label: "Delayed test", done: isPhaseComplete(state, "delayed") },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  const nextIndex = steps.findIndex((step) => !step.done);
  const statusText =
    doneCount === 0
      ? "Not started"
      : doneCount === steps.length
        ? "Complete"
        : `${String(doneCount)} of ${String(steps.length)} steps`;

  return (
    <div
      className={`study-bar${className === undefined ? "" : ` ${className}`}`}
      role="region"
      aria-label="Study progress"
      data-testid="study-bar"
    >
      <span className="study-bar-title">Study</span>
      <span className="study-bar-status">{statusText}</span>
      <span className="study-bar-progress" aria-hidden="true">
        {steps.map((step, index) => (
          <span
            key={step.label}
            className="study-bar-dot"
            data-done={step.done}
            data-next={index === nextIndex}
          />
        ))}
      </span>
      <span className="sr-only" aria-live="polite">
        {steps
          .map((step) => `${step.label}: ${step.done ? "done" : "not done"}`)
          .join(". ")}
      </span>
      <div className="study-bar-actions">
        {onExport === undefined ? null : (
          <>
            <Button variant="quiet" onClick={() => onExport("json")}>
              Export JSON
            </Button>
            <Button variant="quiet" onClick={() => onExport("csv")}>
              Export CSV
            </Button>
          </>
        )}
        {onReset === undefined ? null : (
          <Button variant="quiet" onClick={onReset}>
            Reset
          </Button>
        )}
        <Button variant="primary" onClick={onOpen}>
          Open study
        </Button>
      </div>
    </div>
  );
}
