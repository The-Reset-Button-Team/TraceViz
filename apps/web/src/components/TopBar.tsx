import { useEffect, useState } from "react";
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

  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (user) {
      void loadStudyStatus();
    } else {
      resetStudy();
    }
  }, [user, loadStudyStatus, resetStudy]);

  const navBtnClass = (active: boolean): string =>
    `min-h-[36px] rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 ${
      active
        ? "border-ink bg-ink text-paper"
        : "border-line bg-[var(--surface-1)] text-ink hover:bg-[var(--surface-2)]"
    }`;

  return (
    <header className="shrink-0 border-b border-line bg-[var(--surface-1)]">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        {/* Left: Brand */}
        <div className="flex min-w-0 items-center justify-between gap-3 max-md:w-full">
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-semibold tracking-tight text-ink">
              {t.appTitle}
            </h1>
            <p className="hidden text-xs text-muted xl:block">{t.tagline}</p>
          </div>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex min-h-[36px] items-center rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-2.5 text-xs font-medium text-ink md:hidden"
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>

        {/* Center: Navigation */}
        <nav
          aria-label={t.appTitle}
          className={`${
            menuOpen ? "flex" : "hidden"
          } flex-wrap items-center gap-1.5 md:flex`}
        >
          {onOpenHome ? (
            <button
              type="button"
              data-testid="nav-home"
              onClick={() => {
                onOpenHome();
                setMenuOpen(false);
              }}
              className={navBtnClass(view === "lab" && showHome)}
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
              setMenuOpen(false);
            }}
            className={navBtnClass(view === "lab" && !showHome)}
          >
            {t.labView}
          </button>
          <button
            type="button"
            data-testid="nav-classes"
            onClick={() => {
              setView("classes");
              setMenuOpen(false);
            }}
            className={navBtnClass(view === "classes")}
          >
            {t.classesView}
          </button>
          {studyEnabled ? (
            <button
              type="button"
              data-testid="nav-study"
              onClick={() => {
                setView("study");
                setMenuOpen(false);
              }}
              className={navBtnClass(view === "study")}
            >
              {t.studyView}
            </button>
          ) : null}
          {user ? (
            <div className="flex items-center gap-1.5">
              <span
                className="max-w-[160px] truncate text-xs text-muted"
                data-testid="signed-in-user"
              >
                {user.email}
              </span>
              <button
                type="button"
                data-testid="nav-logout"
                onClick={() => void logout()}
                className={navBtnClass(false)}
              >
                {t.signOut}
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="nav-auth"
              onClick={() => {
                setView("auth");
                setMenuOpen(false);
              }}
              className={navBtnClass(view === "auth")}
            >
              {t.signIn}
            </button>
          )}
        </nav>

        {/* Right: Algorithm picker, Verified badge, Theme toggle */}
        <div
          className={`${
            menuOpen ? "flex" : "hidden"
          } flex-wrap items-center gap-2 md:flex`}
        >
          <label className="flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-2.5 text-xs text-muted">
            <span>{t.algorithm}</span>
            <select
              id="algorithm-select"
              value={algorithmId}
              onChange={(event) =>
                selectAlgorithm(event.target.value as AlgorithmId)
              }
              className="bg-transparent font-medium text-ink focus-visible:outline-none"
            >
              {ALGORITHM_IDS.map((id) => (
                <option key={id} value={id}>
                  {ALGORITHM_REGISTRY[id].title}
                </option>
              ))}
            </select>
          </label>

          <VerifiedBadge />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
