import { useEffect } from "react";
import {
  ALGORITHM_IDS,
  ALGORITHM_REGISTRY,
  type AlgorithmId,
} from "@traceviz/algos";
import { t } from "../i18n/en";
import { useAuthStore } from "../store/useAuthStore";
import { useLabStore } from "../store/useLabStore";
import { useStudyStore } from "../store/useStudyStore";
import { ThemeToggle } from "./ThemeToggle";
import { VerifiedBadge } from "./VerifiedBadge";

type TopBarProps = {
  showHome?: boolean;
  onOpenHome?: () => void;
  onCloseHome?: () => void;
};

export function TopBar({
  showHome = false,
  onOpenHome,
  onCloseHome,
}: TopBarProps): JSX.Element {
  const algorithmId = useLabStore((state) => state.algorithmId);
  const selectAlgorithm = useLabStore((state) => state.selectAlgorithm);

  const view = useAuthStore((s) => s.view);
  const user = useAuthStore((s) => s.user);
  const setView = useAuthStore((s) => s.setView);
  const logout = useAuthStore((s) => s.logout);

  const studyEnabled = useStudyStore((s) => s.enabled);
  const loadStudyStatus = useStudyStore((s) => s.loadStatus);
  const resetStudy = useStudyStore((s) => s.reset);

  useEffect(() => {
    if (user) {
      void loadStudyStatus();
    } else {
      resetStudy();
    }
  }, [user, loadStudyStatus, resetStudy]);

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold tracking-tight">
            {t.appTitle}
          </h1>
          <p className="text-xs text-muted">{t.tagline}</p>
        </div>

        <nav aria-label={t.appTitle} className="flex flex-wrap items-center gap-2">
          {onOpenHome ? (
            <button
              type="button"
              data-testid="nav-home"
              onClick={onOpenHome}
              className={`rounded-[var(--radius-control)] border px-2.5 py-1 text-xs focus-visible:outline focus-visible:outline-2 ${
                view === "lab" && showHome
                  ? "border-ink bg-ink text-paper"
                  : "border-line bg-paper hover:bg-tint"
              }`}
            >
              Overview
            </button>
          ) : null}
          <button
            type="button"
            data-testid="nav-lab"
            onClick={() => {
              onCloseHome?.();
              setView("lab");
            }}
            className={`rounded-[var(--radius-control)] border px-2.5 py-1 text-xs focus-visible:outline focus-visible:outline-2 ${
              view === "lab" && !showHome
                ? "border-ink bg-ink text-paper"
                : "border-line bg-paper hover:bg-tint"
            }`}
          >
            {t.labView}
          </button>
          <button
            type="button"
            data-testid="nav-classes"
            onClick={() => setView("classes")}
            className={`border px-2.5 py-1 text-xs focus-visible:outline focus-visible:outline-2 ${
              view === "classes"
                ? "border-ink bg-ink text-paper"
                : "border-line bg-paper hover:bg-tint"
            }`}
          >
            {t.classesView}
          </button>
          {studyEnabled ? (
            <button
              type="button"
              data-testid="nav-study"
              onClick={() => setView("study")}
              className={`border px-2.5 py-1 text-xs focus-visible:outline focus-visible:outline-2 ${
                view === "study"
                  ? "border-ink bg-ink text-paper"
                  : "border-line bg-paper hover:bg-tint"
              }`}
            >
              {t.studyView}
            </button>
          ) : null}
          {user ? (
            <div className="flex items-center gap-2">
              <span
                className="text-xs text-muted"
                data-testid="signed-in-user"
              >
                {user.email}
              </span>
              <button
                type="button"
                data-testid="nav-logout"
                onClick={() => void logout()}
                className="border border-line bg-paper px-2.5 py-1 text-xs hover:bg-tint focus-visible:outline focus-visible:outline-2"
              >
                {t.signOut}
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="nav-auth"
              onClick={() => setView("auth")}
              className={`border px-2.5 py-1 text-xs focus-visible:outline focus-visible:outline-2 ${
                view === "auth"
                  ? "border-ink bg-ink text-paper"
                  : "border-line bg-paper hover:bg-tint"
              }`}
            >
              {t.signIn}
            </button>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <label
            htmlFor="algorithm-select"
            className="text-xs text-muted"
          >
            {t.algorithm}
          </label>
          <select
            id="algorithm-select"
            value={algorithmId}
            onChange={(event) =>
              selectAlgorithm(event.target.value as AlgorithmId)
            }
            className="border border-line bg-paper px-2 py-1 text-xs"
          >
            {ALGORITHM_IDS.map((id) => (
              <option key={id} value={id}>
                {ALGORITHM_REGISTRY[id].title}
              </option>
            ))}
          </select>
        </div>

        <VerifiedBadge />
        <ThemeToggle />
      </div>
    </header>
  );
}
