import { useState, type FormEvent } from "react";
import { t } from "../i18n/en";
import { apiClient } from "../lib/api";
import { downloadJson } from "../lib/download";
import { useAuthStore } from "../store/useAuthStore";
import { AnimatedTooltip } from "./ui/animated-tooltip";
import { BentoGrid, BentoGridItem } from "./ui/bento-grid";

export function ClassPanel(): JSX.Element {
  const user = useAuthStore((s) => s.user);
  const classes = useAuthStore((s) => s.classes);
  const classesLoading = useAuthStore((s) => s.classesLoading);
  const classesError = useAuthStore((s) => s.classesError);
  const activeClassId = useAuthStore((s) => s.activeClassId);
  const attempts = useAuthStore((s) => s.attempts);
  const selectedClassId = useAuthStore((s) => s.selectedClassId);
  const report = useAuthStore((s) => s.report);
  const reportLoading = useAuthStore((s) => s.reportLoading);
  const reportError = useAuthStore((s) => s.reportError);

  const setView = useAuthStore((s) => s.setView);
  const setActiveClassId = useAuthStore((s) => s.setActiveClassId);
  const loadClasses = useAuthStore((s) => s.loadClasses);
  const createClass = useAuthStore((s) => s.createClass);
  const joinClass = useAuthStore((s) => s.joinClass);
  const loadReport = useAuthStore((s) => s.loadReport);

  const [joinCode, setJoinCode] = useState("");
  const [newClassName, setNewClassName] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!user) {
    return (
      <main
        className="mx-auto w-full max-w-4xl px-4 py-8"
        data-testid="class-panel"
      >
        <div className="rounded-[var(--radius-plate)] border border-line bg-[var(--surface-1)] p-6 shadow-[var(--shadow-plate)]">
          <h2 className="mb-2 text-[20px] font-semibold tracking-tight text-ink">
            {t.classes}
          </h2>
          <p className="mb-4 text-sm text-muted">{t.guestMode}</p>
          <button
            type="button"
            onClick={() => setView("auth")}
            className="min-h-[36px] rounded-[var(--radius-control)] border border-ink bg-ink px-4 py-2 text-xs font-medium text-paper hover:opacity-90"
          >
            {t.signIn}
          </button>
        </div>
      </main>
    );
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!joinCode.trim()) {
      return;
    }
    const ok = await joinClass(joinCode.trim());
    if (ok) {
      setJoinCode("");
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!newClassName.trim()) {
      return;
    }
    const ok = await createClass(newClassName.trim());
    if (ok) {
      setNewClassName("");
    }
  }

  async function handleDownload(): Promise<void> {
    downloadJson("traceviz-my-data.json", await apiClient.getMeExport());
  }

  function handleCopy(id: string, code: string): void {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
  }

  return (
    <main
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6"
      data-testid="class-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{t.classes}</h2>
          <p className="text-xs text-muted">
            {t.signedInAs} {user.email} ({user.role})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="download-my-data"
            onClick={() => void handleDownload()}
            className="border border-line px-3 py-1.5 text-xs hover:bg-tint focus-visible:outline focus-visible:outline-2"
          >
            {t.downloadMyData}
          </button>
          <button
            type="button"
            onClick={() => setView("lab")}
            className="border border-line px-3 py-1.5 text-xs hover:bg-tint focus-visible:outline focus-visible:outline-2"
          >
            {t.backToLab}
          </button>
        </div>
      </div>

      {classesError ? (
        <div
          role="alert"
          className="flex items-center justify-between border border-red-600 dark:border-red-400 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-900 dark:text-red-200"
        >
          <span>{classesError}</span>
          <button
            type="button"
            onClick={() => void loadClasses()}
            className="border border-red-600 dark:border-red-400 px-2 py-0.5 text-xs"
          >
            {t.retry}
          </button>
        </div>
      ) : null}

      <BentoGrid className="lg:grid-cols-3">
        <BentoGridItem
          title={String(classes.length)}
          description={t.classes}
          className="bg-[var(--surface-1)] shadow-[var(--shadow-plate)]"
        />
        <BentoGridItem
          title={user.role === "teacher" ? t.teacher : t.learner}
          description={t.role}
          className="bg-[var(--surface-1)] shadow-[var(--shadow-plate)]"
        />
        <BentoGridItem
          title={String(attempts.length)}
          description={t.recentAttempts}
          className="bg-[var(--surface-1)] shadow-[var(--shadow-plate)]"
        />
      </BentoGrid>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {user.role === "teacher" ? (
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="space-y-3 rounded-[var(--radius-plate)] border border-line bg-[var(--surface-1)] p-4 shadow-[var(--shadow-plate)]"
          >
            <h3 className="text-sm font-semibold">{t.createClass}</h3>
            <div>
              <label
                htmlFor="create-class-input"
                className="mb-1 block text-xs font-medium"
              >
                {t.className}
              </label>
              <div className="flex gap-2">
                <input
                  id="create-class-input"
                  data-testid="create-class-input"
                  type="text"
                  required
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  className="min-h-[36px] flex-1 rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-1.5 text-sm focus-visible:outline focus-visible:outline-2"
                />
                <button
                  type="submit"
                  data-testid="create-class-submit"
                  className="min-h-[36px] rounded-[var(--radius-control)] border border-ink bg-ink px-4 py-1.5 text-xs font-medium text-paper"
                >
                  {t.create}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form
            onSubmit={(e) => void handleJoin(e)}
            className="space-y-3 rounded-[var(--radius-plate)] border border-line bg-[var(--surface-1)] p-4 shadow-[var(--shadow-plate)]"
          >
            <h3 className="text-sm font-semibold">{t.joinClass}</h3>
            <div>
              <label
                htmlFor="join-code-input"
                className="mb-1 block text-xs font-medium"
              >
                {t.joinCode}
              </label>
              <div className="flex gap-2">
                <input
                  id="join-code-input"
                  data-testid="join-code-input"
                  type="text"
                  required
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  className="min-h-[36px] flex-1 rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-1.5 text-sm uppercase focus-visible:outline focus-visible:outline-2"
                />
                <button
                  type="submit"
                  data-testid="join-class-submit"
                  className="min-h-[36px] rounded-[var(--radius-control)] border border-ink bg-ink px-4 py-1.5 text-xs font-medium text-paper"
                >
                  {t.join}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="rounded-[var(--radius-plate)] border border-line bg-[var(--surface-1)] p-4 shadow-[var(--shadow-plate)]">
          <h3 className="mb-3 text-sm font-semibold">{t.classes}</h3>
          {classesLoading ? (
            <p className="text-xs text-muted">{t.loading}</p>
          ) : classes.length === 0 ? (
            <p className="text-xs text-muted">{t.noClasses}</p>
          ) : (
            <ul className="space-y-2" data-testid="class-list">
              {classes.map((cls) => (
                <li
                  key={cls.id}
                  className="flex flex-wrap items-center justify-between gap-2 border border-line px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium">{cls.name}</div>
                    <div className="text-muted">
                      {t.joinCode}: <code>{cls.joinCode}</code> · {t.members}:{" "}
                      {cls.memberCount}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {user.role === "teacher" ? (
                      <>
                        <button
                          type="button"
                          data-testid={`copy-join-code-${cls.joinCode}`}
                          onClick={() => handleCopy(cls.id, cls.joinCode)}
                          className="border border-line px-2 py-1 hover:bg-tint"
                        >
                          {copiedId === cls.id ? t.copied : t.copyJoinCode}
                        </button>
                        <button
                          type="button"
                          data-testid={`view-report-${cls.joinCode}`}
                          onClick={() => void loadReport(cls.id)}
                          className="border border-ink bg-ink px-2 py-1 text-paper"
                        >
                          {t.misconceptionReport}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveClassId(cls.id)}
                        className={`border px-2 py-1 ${
                          activeClassId === cls.id
                            ? "border-ink bg-ink text-paper"
                            : "border-line hover:bg-tint"
                        }`}
                      >
                        {t.activeClass}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {user.role === "teacher" ? (
        <section className="rounded-[var(--radius-plate)] border border-line bg-[var(--surface-1)] p-4 shadow-[var(--shadow-plate)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{t.misconceptionReport}</h3>
            {selectedClassId ? (
              <a
                data-testid="download-csv-link"
                href={apiClient.getClassReportCsvUrl(selectedClassId)}
                download
                className="inline-flex min-h-[36px] items-center rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-1 text-xs font-medium hover:bg-[var(--surface-2)]"
              >
                {t.downloadCsv}
              </a>
            ) : null}
          </div>

          {!selectedClassId ? (
            <p className="text-xs text-muted">{t.selectClassToViewReport}</p>
          ) : reportLoading ? (
            <p className="text-xs text-muted">{t.loading}</p>
          ) : reportError ? (
            <p role="alert" className="text-xs text-red-900 dark:text-red-200">
              {reportError}
            </p>
          ) : !report || report.rows.length === 0 ? (
            <p className="text-xs text-muted">{t.noReportRows}</p>
          ) : (
            <div className="overflow-x-auto">
              <table
                className="w-full border-collapse text-left text-xs"
                data-testid="report-table"
              >
                <thead>
                  <tr className="sticky top-0 border-b border-line bg-paper-raised">
                    <th className="py-2 pr-3 font-medium">{t.learnerRef}</th>
                    <th className="py-2 pr-3 font-medium">{t.learnerEmail}</th>
                    <th className="py-2 pr-3 font-medium">{t.algorithm}</th>
                    <th className="py-2 pr-3 font-medium">{t.eventType}</th>
                    <th className="py-2 pr-3 font-medium">{t.seq}</th>
                    <th className="py-2 pr-3 font-medium">{t.attempts}</th>
                    <th className="py-2 pr-3 font-medium">
                      <AnimatedTooltip label="Incorrect predictions at this step">
                        <span>{t.mispredictions}</span>
                      </AnimatedTooltip>
                    </th>
                    <th className="py-2 font-medium">{t.accuracy}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr
                      key={`${row.learnerRef}-${row.algorithm}-${row.eventType}-${String(row.seq)}`}
                      className="border-b border-line"
                    >
                      <td className="py-2 pr-3 font-mono">{row.learnerRef}</td>
                      <td className="py-2 pr-3">{row.learnerEmail ?? "-"}</td>
                      <td className="py-2 pr-3">{row.algorithm}</td>
                      <td className="py-2 pr-3">{row.eventType}</td>
                      <td className="py-2 pr-3">{row.seq}</td>
                      <td className="py-2 pr-3">{row.attempts}</td>
                      <td className="py-2 pr-3">{row.mispredictions}</td>
                      <td className="py-2">
                        {Math.round(row.accuracy * 100)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="border border-line bg-paper p-4">
          <h3 className="mb-3 text-sm font-semibold">{t.recentAttempts}</h3>
          {attempts.length === 0 ? (
            <p className="text-xs text-muted">{t.noAttempts}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">{t.algorithm}</th>
                    <th className="py-2 pr-3 font-medium">{t.mode}</th>
                    <th className="py-2 pr-3 font-medium">{t.eventType}</th>
                    <th className="py-2 pr-3 font-medium">{t.seq}</th>
                    <th className="py-2 pr-3 font-medium">{t.score}</th>
                    <th className="py-2 font-medium">{t.latency}</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.slice(0, 20).map((att) => (
                    <tr key={att.id} className="border-b border-line">
                      <td className="py-2 pr-3">{att.algorithm}</td>
                      <td className="py-2 pr-3">{att.mode}</td>
                      <td className="py-2 pr-3">{att.eventType}</td>
                      <td className="py-2 pr-3">{att.seq}</td>
                      <td className="py-2 pr-3">
                        {att.correct ? t.correct : t.incorrect}
                      </td>
                      <td className="py-2">{att.latencyMs}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
