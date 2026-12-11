import { useEffect, useRef, useState, type FormEvent } from "react";
import { t } from "../i18n/en";
import { apiClient } from "../lib/api";
import { downloadJson } from "../lib/download";
import { useAuthStore } from "../store/useAuthStore";
import { useLabStore } from "../store/useLabStore";
import { useStudyStore } from "../store/useStudyStore";
import type { StudyArm, StudyPhase } from "../types/api";

const ARM_DESCRIPTION: Record<StudyArm, string> = {
  text: t.studyArmText,
  passive: t.studyArmPassive,
  predict_bughunt: t.studyArmPredict,
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function StudyPanel(): JSX.Element {
  const user = useAuthStore((s) => s.user);
  const setView = useAuthStore((s) => s.setView);
  const resetSession = useAuthStore((s) => s.resetSession);
  const setLabMode = useLabStore((s) => s.setMode);

  const statusLoaded = useStudyStore((s) => s.statusLoaded);
  const enabled = useStudyStore((s) => s.enabled);
  const consented = useStudyStore((s) => s.consented);
  const assignment = useStudyStore((s) => s.assignment);
  const loading = useStudyStore((s) => s.loading);
  const submitting = useStudyStore((s) => s.submitting);
  const error = useStudyStore((s) => s.error);
  const lastTestAt = useStudyStore((s) => s.lastTestAt);
  const loadAssignment = useStudyStore((s) => s.loadAssignment);
  const grantConsent = useStudyStore((s) => s.grantConsent);
  const submitTest = useStudyStore((s) => s.submitTest);
  const recordEvent = useStudyStore((s) => s.recordEvent);
  const deleteAccount = useStudyStore((s) => s.deleteAccount);

  const [answer, setAnswer] = useState("");
  const exposedRef = useRef<string | null>(null);

  useEffect(() => {
    if (assignment && exposedRef.current !== assignment.studyId) {
      exposedRef.current = assignment.studyId;
      void recordEvent("arm_exposed", { arm: assignment.arm });
    }
  }, [assignment, recordEvent]);

  if (!user) {
    return (
      <main
        className="mx-auto w-full max-w-3xl px-4 py-8"
        data-testid="study-panel"
      >
        <div className="border border-line bg-paper p-6">
          <h2 className="mb-2 text-lg font-semibold">{t.studyTitle}</h2>
          <p className="mb-4 text-sm text-muted">{t.studySignIn}</p>
          <button
            type="button"
            onClick={() => setView("auth")}
            className="border border-ink bg-ink px-4 py-2 text-xs font-medium text-paper"
          >
            {t.signIn}
          </button>
        </div>
      </main>
    );
  }

  if (statusLoaded && !enabled) {
    return (
      <main
        className="mx-auto w-full max-w-3xl px-4 py-8"
        data-testid="study-panel"
      >
        <div className="border border-line bg-paper p-6">
          <h2 className="mb-2 text-lg font-semibold">{t.studyTitle}</h2>
          <p className="text-sm text-muted">{t.studyDisabled}</p>
        </div>
      </main>
    );
  }

  const preDone = assignment?.preTestAt !== null && assignment?.preTestAt !== undefined;
  const postDone = assignment?.postTestAt !== null && assignment?.postTestAt !== undefined;
  const delayedDone = Boolean(lastTestAt.delayed);
  const delayedDue =
    assignment !== null && new Date(assignment.delayedDueAt).getTime() <= Date.now();

  async function handleTest(
    event: FormEvent<HTMLFormElement>,
    phase: StudyPhase,
  ): Promise<void> {
    event.preventDefault();
    if (!answer.trim()) {
      return;
    }
    const ok = await submitTest(phase, { text: answer.trim() });
    if (ok) {
      setAnswer("");
    }
  }

  async function handleDownload(): Promise<void> {
    downloadJson("traceviz-my-data.json", await apiClient.getMeExport());
  }

  async function handleDelete(): Promise<void> {
    if (!window.confirm(t.deleteAccountConfirm)) {
      return;
    }
    const ok = await deleteAccount();
    if (ok) {
      resetSession();
    }
  }

  function testCard(phase: StudyPhase): JSX.Element {
    const done =
      phase === "pre" ? preDone : phase === "post" ? postDone : delayedDone;
    const allowed =
      phase === "pre"
        ? !preDone
        : phase === "post"
          ? preDone && !postDone
          : postDone && delayedDue && !delayedDone;
    const recorded = lastTestAt[phase];
    const label =
      phase === "pre"
        ? t.studyPreTest
        : phase === "post"
          ? t.studyPostTest
          : `${t.studyDelayedTest} (${t.studyDelayedDue}: ${formatDate(
              assignment?.delayedDueAt ?? "",
            )})`;

    return (
      <li
        key={phase}
        className="border border-line bg-paper p-4"
        data-testid={`study-test-${phase}`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium">{label}</p>
          <span className="text-xs text-muted">
            {done ? t.studyDone : t.studyPending}
          </span>
        </div>
        {recorded ? (
          <p className="text-xs text-muted">
            {t.studyTestRecorded} {formatDate(recorded)}
          </p>
        ) : (
          <form
            onSubmit={(event) => void handleTest(event, phase)}
            className="space-y-2"
          >
            <label className="block text-xs text-muted" htmlFor={`study-${phase}-answer`}>
              {t.studyAnswer}
            </label>
            <textarea
              id={`study-${phase}-answer`}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder={t.studyAnswerPlaceholder}
              disabled={!allowed}
              className="h-20 w-full border border-line bg-paper px-2 py-1 text-sm disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!allowed || submitting}
              data-testid={`study-submit-${phase}`}
              className="border border-ink bg-ink px-3 py-1 text-xs font-medium text-paper disabled:opacity-50"
            >
              {t.studySubmitAnswer}
            </button>
          </form>
        )}
      </li>
    );
  }

  return (
    <main
      className="mx-auto w-full max-w-3xl px-4 py-8"
      data-testid="study-panel"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t.studyTitle}</h2>
        <button
          type="button"
          onClick={() => setView("lab")}
          className="border border-line px-2 py-1 text-xs hover:bg-tint focus-visible:outline focus-visible:outline-2"
        >
          {t.backToLab}
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="mb-4 border border-red-600 dark:border-red-400 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-900 dark:text-red-200"
        >
          {error}
        </p>
      ) : null}

      {!consented ? (
        <section className="rounded-[var(--radius-plate)] border border-line bg-[var(--surface-1)] p-6 shadow-[var(--shadow-plate)]">
          <h3 className="mb-2 text-base font-semibold">{t.studyConsentTitle}</h3>
          <p className="mb-3 text-sm text-muted">{t.studyIntro}</p>
          <p className="mb-4 rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] p-3 text-sm">
            {t.studyConsentBody}
          </p>
          <button
            type="button"
            data-testid="study-consent-grant"
            disabled={submitting}
            onClick={() => void grantConsent(true)}
            className="min-h-[36px] rounded-[var(--radius-control)] border border-ink bg-ink px-4 py-2 text-xs font-medium text-paper disabled:opacity-50"
          >
            {t.studyConsentGrant}
          </button>
        </section>
      ) : !assignment ? (
        <section className="border border-line bg-paper p-6">
          <p className="mb-4 text-sm">{loading ? t.loading : t.studyAssigned}</p>
          <button
            type="button"
            data-testid="study-continue"
            disabled={loading}
            onClick={() => void loadAssignment()}
            className="border border-ink bg-ink px-4 py-2 text-xs font-medium text-paper disabled:opacity-50"
          >
            {t.studyContinue}
          </button>
        </section>
      ) : (
        <>
          <section className="mb-4 border border-line bg-paper p-6">
            <h3 className="mb-2 text-base font-semibold">{t.studyProgress}</h3>
            <p className="mb-1 text-sm">{ARM_DESCRIPTION[assignment.arm]}</p>
            <p className="text-xs text-muted">
              {t.studyAssigned} {formatDate(assignment.assignedAt)}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="study-practice-watch"
                onClick={() => {
                  setLabMode("watch");
                  setView("lab");
                }}
                className="border border-ink bg-ink px-3 py-1 text-xs font-medium text-paper"
              >
                {t.practiceWatch}
              </button>
              {assignment.arm === "predict_bughunt" ? (
                <>
                  <button
                    type="button"
                    data-testid="study-practice-predict"
                    onClick={() => {
                      setLabMode("predict");
                      setView("lab");
                    }}
                    className="border border-line bg-paper px-3 py-1 text-xs hover:bg-tint"
                  >
                    {t.practicePredict}
                  </button>
                  <button
                    type="button"
                    data-testid="study-practice-bughunt"
                    onClick={() => {
                      setLabMode("bug-hunt");
                      setView("lab");
                    }}
                    className="border border-line bg-paper px-3 py-1 text-xs hover:bg-tint"
                  >
                    {t.practiceBugHunt}
                  </button>
                </>
              ) : null}
            </div>
          </section>

          <ol className="space-y-3">{["pre", "post", "delayed"].map((phase) => testCard(phase as StudyPhase))}</ol>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="border border-line bg-paper px-3 py-1 text-xs hover:bg-tint"
            >
              {t.downloadMyData}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void grantConsent(false)}
              className="border border-line bg-paper px-3 py-1 text-xs hover:bg-tint disabled:opacity-50"
            >
              {t.studyConsentRevoke}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDelete()}
              className="border border-red-600 dark:border-red-400 px-3 py-1 text-xs text-red-900 dark:text-red-200 disabled:opacity-50"
            >
              {t.deleteAccount}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
