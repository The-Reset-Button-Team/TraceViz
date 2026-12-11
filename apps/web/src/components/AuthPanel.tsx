import { useState, type FormEvent } from "react";
import { t } from "../i18n/en";
import { apiClient } from "../lib/api";
import { useAuthStore } from "../store/useAuthStore";
import type { Role } from "../types/api";

export function AuthPanel(): JSX.Element {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("learner");

  const authLoading = useAuthStore((s) => s.authLoading);
  const authError = useAuthStore((s) => s.authError);
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const setView = useAuthStore((s) => s.setView);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (mode === "login") {
      await login(email, password);
    } else {
      await register(email, password, role);
    }
  }

  return (
    <main
      className="mx-auto w-full max-w-md px-4 py-8"
      data-testid="auth-panel"
    >
      <div className="rounded-[var(--radius-plate)] border border-line bg-[var(--surface-1)] p-6 shadow-[var(--shadow-plate)]">
        <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
          <h2 className="text-[20px] font-semibold tracking-tight text-ink">
            {mode === "login" ? t.signIn : t.signUp}
          </h2>
          <button
            type="button"
            onClick={() => setView("lab")}
            className="min-h-[36px] rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-1 text-xs font-medium text-ink hover:bg-[var(--surface-2)] focus-visible:outline focus-visible:outline-2"
          >
            {t.backToLab}
          </button>
        </div>

        {authError ? (
          <div
            role="alert"
            data-testid="auth-error"
            className="mb-4 rounded-[var(--radius-control)] border border-vermilion bg-[var(--surface-2)] px-3 py-2 text-xs text-vermilion"
          >
            {authError}
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="auth-email"
              className="mb-1 block text-xs font-medium text-ink"
            >
              {t.email}
            </label>
            <input
              id="auth-email"
              data-testid="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[36px] w-full rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-2 text-sm text-ink focus-visible:outline focus-visible:outline-2"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1 block text-xs font-medium text-ink"
            >
              {t.password}
            </label>
            <input
              id="auth-password"
              data-testid="auth-password"
              type="password"
              required
              minLength={mode === "register" ? 8 : 1}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[36px] w-full rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-2 text-sm text-ink focus-visible:outline focus-visible:outline-2"
            />
          </div>

          {mode === "register" ? (
            <div>
              <label
                htmlFor="auth-role"
                className="mb-1 block text-xs font-medium text-ink"
              >
                {t.role}
              </label>
              <select
                id="auth-role"
                data-testid="auth-role"
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="min-h-[36px] w-full rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-2 text-sm text-ink focus-visible:outline focus-visible:outline-2"
              >
                <option value="learner">{t.learner}</option>
                <option value="teacher">{t.teacher}</option>
              </select>
            </div>
          ) : null}

          <button
            type="submit"
            data-testid="auth-submit"
            disabled={authLoading}
            className="min-h-[36px] w-full rounded-[var(--radius-control)] border border-ink bg-ink px-4 py-2 text-sm font-medium text-paper hover:opacity-90 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {authLoading
              ? t.loading
              : mode === "login"
                ? t.signIn
                : t.signUp}
          </button>
        </form>

        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <a
            href={apiClient.oauthUrl("github")}
            className="flex min-h-[36px] w-full items-center justify-center rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-2 text-xs font-medium text-ink hover:bg-[var(--surface-2)] focus-visible:outline focus-visible:outline-2"
          >
            {t.continueWithGithub}
          </a>
          <a
            href={apiClient.oauthUrl("google")}
            className="flex min-h-[36px] w-full items-center justify-center rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-2 text-xs font-medium text-ink hover:bg-[var(--surface-2)] focus-visible:outline focus-visible:outline-2"
          >
            {t.continueWithGoogle}
          </a>
        </div>

        <div className="mt-4 text-center">
          <button
            type="button"
            data-testid="auth-toggle-mode"
            onClick={() =>
              setMode((prev) => (prev === "login" ? "register" : "login"))
            }
            className="text-xs underline focus-visible:outline focus-visible:outline-2"
          >
            {mode === "login" ? t.needAccount : t.haveAccount}
          </button>
        </div>
      </div>
    </main>
  );
}
