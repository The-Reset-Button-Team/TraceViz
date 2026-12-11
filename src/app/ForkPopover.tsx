import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import * as Popover from "@radix-ui/react-popover";
import { X } from "lucide-react";
import type { Edit } from "../fork";
import type { PredictionAnswer, PredictionQuestion } from "../learn";
import { Button, IconButton } from "./ui";
import {
  currentRun,
  dataTargetFor,
  decisionTargetFor,
  predictionQuestionFor,
  type Session,
} from "./run-session";

export type ForkRunOutcome =
  | {
      readonly ok: true;
      readonly correct: boolean;
      readonly gradeLine: string;
      readonly detail: string;
    }
  | { readonly ok: false; readonly message: string };

export type ForkPopoverProps = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly anchorLeft: number | string;
  readonly session: Session;
  /** Event index selected on the timeline. */
  readonly seq: number;
  readonly onFork: (
    seq: number,
    edit: Edit,
    question: PredictionQuestion,
    answer: PredictionAnswer,
  ) => ForkRunOutcome;
  /** Fallback when the step has neither a data array nor a decision. */
  readonly onEditCode?: (() => void) | undefined;
};

type Mode = "choose" | "data" | "decision" | "prediction" | "result";

export function ForkPopover(props: ForkPopoverProps): ReactElement {
  const { open, onOpenChange, anchorLeft, session, seq, onFork, onEditCode } = props;
  const [mode, setMode] = useState<Mode>("choose");
  const [kind, setKind] = useState<"data" | "decision" | null>(null);
  const [indexText, setIndexText] = useState("0");
  const [valueText, setValueText] = useState("0");
  const [stepText, setStepText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ForkRunOutcome | null>(null);

  const run = currentRun(session);
  const event = run.events[seq];
  const dataTarget = open ? dataTargetFor(session, seq + 1) : null;
  const decisionTarget = open ? decisionTargetFor(session, seq + 1) : null;

  useEffect(() => {
    if (!open) {
      return;
    }
    setMode("choose");
    setKind(null);
    setError(null);
    setResult(null);
    setStepText("");
    setIndexText("0");
    setValueText(String(dataTarget?.value ?? 0));
  }, [open, seq]);

  const chooseData = (): void => {
    if (dataTarget === null) {
      return;
    }
    setIndexText(String(dataTarget.index));
    setValueText(String(dataTarget.value));
    setError(null);
    setKind("data");
    setMode("data");
  };

  const chooseDecision = (): void => {
    if (decisionTarget === null) {
      return;
    }
    setError(null);
    setKind("decision");
    setMode("decision");
  };

  const pendingEdit = (): Edit | null => {
    if (mode !== "prediction") {
      return null;
    }
    if (kind === "data" && dataTarget !== null) {
      const index = Number(indexText);
      const value = Number(valueText);
      if (!Number.isInteger(index) || index < 0) {
        return null;
      }
      if (!Number.isFinite(value)) {
        return null;
      }
      return { kind: "data", index, value };
    }
    if (kind === "decision" && decisionTarget !== null) {
      return {
        kind: "decision",
        atBuiltinCall: decisionTarget.atBuiltinCall,
        returnValue: decisionTarget.returnValue,
      };
    }
    return null;
  };

  const validateData = (): boolean => {
    if (dataTarget === null) {
      setError("This run has no numeric array to edit.");
      return false;
    }
    const index = Number(indexText);
    if (!Number.isInteger(index) || index < 0 || index >= dataTarget.array.length) {
      setError(`Index must be between 0 and ${String(dataTarget.array.length - 1)}.`);
      return false;
    }
    if (!Number.isFinite(Number(valueText))) {
      setError("Value must be a number.");
      return false;
    }
    setError(null);
    return true;
  };

  const toPrediction = (): void => {
    if (mode === "data" && !validateData()) {
      return;
    }
    setMode("prediction");
  };

  const runPrediction = (answer: PredictionAnswer): void => {
    const edit = pendingEdit();
    if (edit === null) {
      setError("The fork edit is not valid.");
      return;
    }
    const question = predictionQuestionFor(
      edit.kind,
      session.pack.id,
      session.program.id,
    );
    const outcome = onFork(seq, edit, question, answer);
    setResult(outcome);
    if (outcome.ok) {
      setMode("result");
    } else {
      setError(outcome.message);
    }
  };

  const question: PredictionQuestion | null =
    mode === "prediction" && kind !== null
      ? predictionQuestionFor(kind, session.pack.id, session.program.id)
      : null;

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Anchor asChild>
        <span
          className="timeline-anchor"
          style={{ left: anchorLeft, position: "absolute", top: 0 }}
        />
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          className="popover-content"
          side="top"
          align="center"
          sideOffset={8}
          collisionPadding={8}
          role="region"
          aria-label="Fork options"
          onPointerDown={(pointer) => pointer.stopPropagation()}
          onPointerUp={(pointer) => pointer.stopPropagation()}
          onClick={(pointer) => pointer.stopPropagation()}
        >
          <div className="popover-head">
            <div>
              <p className="popover-title">Fork at step {seq + 1}</p>
              <p className="popover-subtitle">
                {event === undefined
                  ? "No event at this step."
                  : `${event.type} at line ${event.source_ref?.line ?? "?"}`}
              </p>
            </div>
            <IconButton
              label="Close fork options"
              onClick={() => onOpenChange(false)}
            >
              <X size={14} strokeWidth={1.5} aria-hidden />
            </IconButton>
          </div>

          {mode === "choose" ? (
            <div className="choice-list">
              <button
                type="button"
                className="choice"
                disabled={dataTarget === null}
                onClick={chooseData}
              >
                <span className="choice-title">Change a value</span>
                <span className="choice-note">
                  {dataTarget === null
                    ? "This run has no numeric array input to edit."
                    : "Edit one input value, then replay on the edited input."}
                </span>
              </button>
              <button
                type="button"
                className="choice"
                disabled={decisionTarget === null}
                onClick={chooseDecision}
              >
                <span className="choice-title">Flip this decision</span>
                <span className="choice-note">
                  {decisionTarget === null
                    ? "This step is not a comparison or discovery decision."
                    : `Invert the ${decisionTarget.eventType} result from ${String(
                        decisionTarget.original,
                      )} to ${String(decisionTarget.returnValue)}.`}
                </span>
              </button>
              {dataTarget === null &&
              decisionTarget === null &&
              onEditCode !== undefined ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    onOpenChange(false);
                    onEditCode();
                  }}
                >
                  Edit the code instead
                </Button>
              ) : null}
            </div>
          ) : null}

          {mode === "data" && dataTarget !== null ? (
            <>
              <div className="field-row">
                <label className="field">
                  Index
                  <input
                    type="number"
                    min={0}
                    max={dataTarget.array.length - 1}
                    step={1}
                    value={indexText}
                    data-invalid={error !== null}
                    onChange={(input) => setIndexText(input.target.value)}
                  />
                </label>
                <label className="field">
                  New value
                  <input
                    type="number"
                    step={1}
                    value={valueText}
                    data-invalid={error !== null}
                    onChange={(input) => setValueText(input.target.value)}
                  />
                </label>
                <Button variant="primary" onClick={toPrediction}>
                  Continue
                </Button>
              </div>
              <p className="choice-note">
                {dataTarget.labels === undefined
                  ? "The challenger replays on an input with this one value changed."
                  : `Editing ${
                      dataTarget.labels[Number(indexText)] ??
                      `value ${indexText}`
                    }. The challenger replays on an input with this value changed.`}
              </p>
              {error === null ? null : <p className="form-error">{error}</p>}
            </>
          ) : null}

          {mode === "decision" && decisionTarget !== null ? (
            <>
              <div className="prediction">
                <p className="prediction-question">
                  Flip the {decisionTarget.eventType} result at step {seq + 1}?
                </p>
                <p className="choice-note">
                  Only the challenger changes. The baseline keeps the reference
                  program on the same input.
                </p>
                <div className="popover-actions">
                  <Button variant="primary" onClick={() => setMode("prediction")}>
                    Continue
                  </Button>
                </div>
              </div>
              {error === null ? null : <p className="form-error">{error}</p>}
            </>
          ) : null}

          {mode === "prediction" && question !== null ? (
            <div className="prediction">
              <p className="prediction-question">{question.prompt}</p>
              {question.kind === "outcome" ? (
                <div className="prediction-actions">
                  <Button variant="primary" onClick={() => runPrediction(true)}>
                    Yes
                  </Button>
                  <Button onClick={() => runPrediction(false)}>No</Button>
                </div>
              ) : (
                <div className="prediction-actions">
                  <label className="field">
                    First differing step
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={stepText}
                      data-invalid={error !== null}
                      onChange={(input) => setStepText(input.target.value)}
                    />
                  </label>
                  <Button
                    variant="primary"
                    disabled={stepText.trim().length === 0}
                    onClick={() => {
                      const step = Number(stepText);
                      if (!Number.isInteger(step) || step < 1) {
                        setError("Enter a step number of at least 1.");
                        return;
                      }
                      runPrediction(step - 1);
                    }}
                  >
                    Run fork
                  </Button>
                </div>
              )}
              {error === null ? null : <p className="form-error">{error}</p>}
            </div>
          ) : null}

          {mode === "result" && result !== null && result.ok ? (
            <div className="prediction">
              <p className="grade" data-correct={result.correct}>
                {result.gradeLine}
              </p>
              <p className="grade-detail">{result.detail}</p>
              <div className="popover-actions">
                <Button
                  onClick={() => {
                    setResult(null);
                    setError(null);
                    setMode("choose");
                  }}
                >
                  Fork again
                </Button>
                <Button variant="quiet" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              </div>
            </div>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
