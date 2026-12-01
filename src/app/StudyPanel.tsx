import type { ReactElement } from "react";
import { useState } from "react";
import { hashSeed } from "../study/assign";
import { STUDY_CONSENT_VERSION, isConsented } from "../study/consent";
import {
  daysUntilDelayed,
  gradeTest,
  isDelayedDue,
  itemsForPhase,
} from "../study/items";
import {
  appendEvent,
  assignStudy,
  defaultStorage,
  exposeArm,
  hasEvent,
  isPhaseComplete,
  loadStudyState,
  recordConsent,
  recordTest,
  saveStudyState,
} from "../study/log";
import { exportCsv, exportJson, resetStudy } from "../study/export";
import {
  STUDY_BLOCK_SIZE,
  type KeyValueStorage,
  type StudyArm,
  type StudyPhase,
  type StudyState,
  type StudyTestResult,
} from "../study/types";
import { Button } from "./ui";
import "../study/study.css";

const DEFAULT_STUDY_SALT = "traceviz-local-study-v1";
const SLOT_SPACE = STUDY_BLOCK_SIZE * 32;

/**
 * Local-first slot choice when no server slot is supplied. Deterministic for a
 * pseudonymous id, and spread over several blocks so local participants are not
 * all placed in the same arm. A central adapter can pass `slotIndex`.
 */
function defaultSlotIndex(salt: string, studyId: string): number {
  return hashSeed(`${salt}:${studyId}:slot`) % SLOT_SPACE;
}

export type StudyPanelProps = {
  readonly storage?: KeyValueStorage;
  readonly salt?: string;
  readonly slotIndex?: number;
  readonly now?: () => Date;
  readonly onClose?: (() => void) | undefined;
  readonly onStateChange?: ((state: StudyState) => void) | undefined;
  readonly className?: string | undefined;
};

type Activity = { readonly title: string; readonly body: string };

/**
 * Say what the learner does, never which arm they are in. The arm label is
 * withheld until the study closes (docs/m4-m7-plan.md contamination control).
 */
function activityForArm(arm: StudyArm): Activity {
  switch (arm) {
    case "text":
      return {
        title: "Read a written walkthrough",
        body: "Read a short written explanation of the algorithm step by step, then answer the questions below.",
      };
    case "svg":
      return {
        title: "Step through an interactive diagram",
        body: "Move through the algorithm yourself in the diagram, inspect each step, then answer the questions below.",
      };
    case "cinema_passive":
      return {
        title: "Watch a generated animation",
        body: "Watch a short generated animation of the algorithm from start to finish, then answer the questions below.",
      };
    case "cinema_interactive":
      return {
        title: "Watch and change the animation",
        body: "Watch the generated animation, pause it, change a value or decision, and see what happens next. Then answer the questions below.",
      };
  }
}

function phaseName(phase: StudyPhase): string {
  if (phase === "pre") return "first";
  if (phase === "post") return "second";
  return "delayed";
}

function recordedScore(
  state: StudyState,
  phase: StudyPhase,
): { correct: number; total: number } | null {
  const event = state.events.filter((entry) => entry.type === `${phase}_test`).at(-1);
  if (event === undefined) return null;
  const correct = event.payload["correct"];
  const total = event.payload["total"];
  if (typeof correct !== "number" || typeof total !== "number") return null;
  return { correct, total };
}

function scoreLine(
  state: StudyState,
  phase: StudyPhase,
  results: Partial<Record<StudyPhase, StudyTestResult>>,
): string {
  const result = results[phase];
  if (result !== undefined) {
    return `${String(result.correct)} of ${String(result.total)} correct`;
  }
  const score = recordedScore(state, phase);
  if (score !== null) {
    return `${String(score.correct)} of ${String(score.total)} correct`;
  }
  return "Recorded";
}

function downloadFile(name: string, content: string, mime: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Full local study panel: consent, pre/post/delayed tests, progress, export and
 * reset. Self-contained; the Workbench can mount it with `storage`/`salt`
 * props later. No LLM, no network, no personal data.
 */
export function StudyPanel(props: StudyPanelProps): ReactElement {
  const [storage] = useState<KeyValueStorage>(() => props.storage ?? defaultStorage());
  const [state, setState] = useState<StudyState>(() => loadStudyState(storage));
  const [agreed, setAgreed] = useState(false);
  const [results, setResults] = useState<Partial<Record<StudyPhase, StudyTestResult>>>({});
  const [confirmReset, setConfirmReset] = useState(false);

  const salt = props.salt ?? DEFAULT_STUDY_SALT;
  const slotIndex = props.slotIndex ?? defaultSlotIndex(salt, state.studyId);
  const currentTime = (): Date => props.now?.() ?? new Date();

  const commit = (next: StudyState): void => {
    setState(next);
    saveStudyState(storage, next);
    props.onStateChange?.(next);
  };

  const consented = isConsented(state.consent);
  const assignment = state.assignment;
  const preDone = isPhaseComplete(state, "pre");
  const exposed = hasEvent(state, "arm_exposed");
  const postDone = isPhaseComplete(state, "post");
  const delayedDone = isPhaseComplete(state, "delayed");
  const due = assignment !== null && isDelayedDue(assignment.delayedDueAt, currentTime());
  const remaining =
    assignment === null
      ? 0
      : daysUntilDelayed(assignment.delayedDueAt, currentTime());

  const grantAndAssign = (): void => {
    const at = currentTime();
    let next = recordConsent(state, true, at);
    next = assignStudy(next, { salt, slotIndex }, at);
    commit(next);
  };

  const withdraw = (): void => {
    commit(recordConsent(state, false, currentTime()));
  };

  const startActivity = (): void => {
    commit(exposeArm(state, currentTime()));
  };

  const submitTest = (phase: StudyPhase, result: StudyTestResult): void => {
    setResults((previous) => ({ ...previous, [phase]: result }));
    commit(recordTest(state, result, currentTime()));
  };

  const exportStudy = (format: "json" | "csv"): void => {
    const at = currentTime();
    const content = format === "json" ? exportJson(state, at) : exportCsv(state);
    downloadFile(
      `traceviz-study-${state.studyId}.${format}`,
      content,
      format === "json" ? "application/json" : "text/csv;charset=utf-8",
    );
    commit(
      appendEvent(
        state,
        { type: "export", payload: { format, bytes: content.length }, at: at.toISOString() },
        at,
      ),
    );
  };

  const doReset = (): void => {
    const fresh = resetStudy(storage);
    setState(fresh);
    setResults({});
    setAgreed(false);
    setConfirmReset(false);
    props.onStateChange?.(fresh);
  };

  const steps: ReadonlyArray<{ label: string; done: boolean; note: string }> = [
    {
      label: "Consent",
      done: consented,
      note: consented ? `Version ${STUDY_CONSENT_VERSION}` : "Required before assignment",
    },
    {
      label: "First test",
      done: preDone,
      note: preDone ? scoreLine(state, "pre", results) : "Before the activity",
    },
    {
      label: "Activity",
      done: exposed,
      note: exposed
        ? assignment === null
          ? "Started"
          : activityForArm(assignment.arm).title
        : "Your assigned explanation",
    },
    {
      label: "Second test",
      done: postDone,
      note: postDone ? scoreLine(state, "post", results) : "After the activity",
    },
    {
      label: "Delayed test",
      done: delayedDone,
      note: delayedDone
        ? scoreLine(state, "delayed", results)
        : assignment === null
          ? "Scheduled after assignment"
          : `Due ${assignment.delayedDueAt.slice(0, 10)}`,
    },
  ];
  const nextIndex = steps.findIndex((step) => !step.done);

  return (
    <section
      className={`study-panel${props.className === undefined ? "" : ` ${props.className}`}`}
      aria-labelledby="study-panel-title"
      data-testid="study-panel"
    >
      <header className="study-panel-head">
        <div>
          <h2 id="study-panel-title" className="study-title">
            Study session
          </h2>
          <p className="study-subtitle">
            Local, pseudonymous, optional. Nothing leaves this browser.
          </p>
        </div>
        {props.onClose === undefined ? null : (
          <Button variant="quiet" onClick={props.onClose}>
            Close
          </Button>
        )}
      </header>

      <div className="study-body">
        {!consented ? (
          <section className="study-section" aria-labelledby="study-consent-title">
            <h3 id="study-consent-title" className="study-section-title">
              Before you begin
            </h3>
            <p className="study-copy">
              This study compares four ways of learning an algorithm. You will
              take a short test, use one explanation, then take the same kind of
              test again and once more after a delay.
            </p>
            <ul className="study-list">
              <li>A random pseudonymous ID is stored in this browser.</li>
              <li>No account, email, or name is recorded.</li>
              <li>
                Answers, timings, and interface events are kept on this device and
                can be exported or deleted at any time.
              </li>
              <li>Consent version: {STUDY_CONSENT_VERSION}</li>
            </ul>
            <div className="study-consent">
              <label className="study-check">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(event) => setAgreed(event.target.checked)}
                />
                <span>I agree to take part in this local study.</span>
              </label>
              <div className="study-actions">
                <Button variant="primary" onClick={grantAndAssign} disabled={!agreed}>
                  Consent and begin
                </Button>
              </div>
            </div>
          </section>
        ) : (
          <>
            <section className="study-section" aria-labelledby="study-progress-title">
              <h3 id="study-progress-title" className="study-section-title">
                Progress
              </h3>
              <ol className="study-progress" aria-label="Study progress">
                {steps.map((step, index) => (
                  <li
                    key={step.label}
                    className="study-step"
                    data-done={step.done}
                    data-next={index === nextIndex}
                  >
                    <span className="study-step-label">
                      {step.done ? "Done:" : index === nextIndex ? "Next:" : "Later:"}{" "}
                      {step.label}
                    </span>
                    <span className="study-step-note">{step.note}</span>
                  </li>
                ))}
              </ol>
            </section>

            {!preDone ? (
              <section className="study-section" aria-labelledby="study-pre-title">
                <h3 id="study-pre-title" className="study-section-title">
                  First test
                </h3>
                <p className="study-copy">
                  Four questions, one per topic. Answer before you see the
                  explanation. Your choices are graded exactly.
                </p>
                <TestForm phase="pre" onSubmit={submitTest} />
              </section>
            ) : (
              <p className="study-notice" role="status">
                First test recorded: {scoreLine(state, "pre", results)}.
              </p>
            )}

            {preDone && !exposed && assignment !== null ? (
              <section className="study-section" aria-labelledby="study-activity-title">
                <h3 id="study-activity-title" className="study-section-title">
                  Your activity
                </h3>
                <p className="study-copy">{activityForArm(assignment.arm).body}</p>
                <div className="study-actions">
                  <Button variant="primary" onClick={startActivity}>
                    Start activity
                  </Button>
                </div>
              </section>
            ) : null}

            {exposed && !postDone ? (
              <section className="study-section" aria-labelledby="study-post-title">
                <h3 id="study-post-title" className="study-section-title">
                  Second test
                </h3>
                <p className="study-copy">
                  After your activity, answer four questions of the same kind.
                </p>
                <TestForm phase="post" onSubmit={submitTest} />
              </section>
            ) : null}

            {postDone ? (
              <p className="study-notice" role="status">
                Second test recorded: {scoreLine(state, "post", results)}.
              </p>
            ) : null}

            {postDone && assignment !== null ? (
              <section className="study-section" aria-labelledby="study-delayed-title">
                <h3 id="study-delayed-title" className="study-section-title">
                  Delayed test
                </h3>
                {delayedDone ? (
                  <p className="study-notice" role="status">
                    Delayed test recorded: {scoreLine(state, "delayed", results)}.
                  </p>
                ) : due ? (
                  <>
                    <p className="study-copy">
                      The delay has passed. Answer four retention questions.
                    </p>
                    <TestForm phase="delayed" onSubmit={submitTest} />
                  </>
                ) : (
                  <p className="study-notice" data-tone="due">
                    Available in {String(remaining)} day{remaining === 1 ? "" : "s"} on{" "}
                    {assignment.delayedDueAt.slice(0, 10)}. This browser will remember
                    your progress.
                  </p>
                )}
              </section>
            ) : null}
          </>
        )}
      </div>

      <footer className="study-footer">
        <span className="study-meta">
          <span>Study ID {state.studyId}</span>
          <span>{state.events.length} events</span>
        </span>
        <div className="study-actions">
          <Button variant="quiet" onClick={() => exportStudy("json")}>
            Export JSON
          </Button>
          <Button variant="quiet" onClick={() => exportStudy("csv")}>
            Export CSV
          </Button>
          {confirmReset ? (
            <>
              <Button variant="danger" onClick={doReset}>
                Confirm reset
              </Button>
              <Button variant="quiet" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="quiet" onClick={() => setConfirmReset(true)}>
              Reset study
            </Button>
          )}
          {consented ? (
            <Button variant="quiet" onClick={withdraw}>
              Withdraw consent
            </Button>
          ) : null}
        </div>
      </footer>
    </section>
  );
}

function TestForm(props: {
  readonly phase: StudyPhase;
  readonly onSubmit: (phase: StudyPhase, result: StudyTestResult) => void;
}): ReactElement {
  const { phase, onSubmit } = props;
  const items = itemsForPhase(phase);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const answered = items.filter((item) => answers[item.id] !== undefined).length;
  const complete = answered === items.length;

  return (
    <form
      className="study-test"
      onSubmit={(event) => {
        event.preventDefault();
        if (!complete) return;
        onSubmit(phase, gradeTest(phase, answers));
      }}
    >
      {items.map((item, index) => (
        <fieldset className="study-question" key={item.id}>
          <legend>
            {String(index + 1)}. {item.prompt}
          </legend>
          <div className="study-choices">
            {item.choices.map((choice) => (
              <label className="study-choice" key={choice.id}>
                <input
                  type="radio"
                  name={`${phase}-${item.id}`}
                  value={choice.id}
                  checked={answers[item.id] === choice.id}
                  onChange={() =>
                    setAnswers((previous) => ({ ...previous, [item.id]: choice.id }))
                  }
                />
                <span>{choice.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="study-actions">
        <Button type="submit" variant="primary" disabled={!complete}>
          Submit {phaseName(phase)} test
        </Button>
        <span className="study-step-note" aria-live="polite">
          {String(answered)} of {String(items.length)} answered
        </span>
      </div>
    </form>
  );
}
