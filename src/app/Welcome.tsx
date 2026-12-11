import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  CornerDownLeft,
  GitBranch,
  Moon,
  Sun,
} from "lucide-react";
import { getPack, allPackSummaries } from "../packs";
import { search } from "../library/search";
import type { SearchMatch } from "../library/search";
import { IconButton } from "./ui";
import type { Theme } from "./theme";
import { WhyDialog } from "./WhyDialog";

export type WelcomeProps = {
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
  readonly onOpen: (
    packId: string,
    programId: string,
    statusNote: string,
  ) => void;
};

type StatusTone = "matched" | "closest" | "none";

type Status = {
  readonly tone: StatusTone;
  readonly text: string;
  readonly closest?:
    | { readonly packId: string; readonly programId: string; readonly title: string }
    | undefined;
};

function matchProgramId(match: SearchMatch): string | null {
  if (match.kind === "program") {
    return match.programId;
  }
  if (match.status === "soon") {
    return null;
  }
  const pack = getPack(match.packId);
  return pack?.programs[0]?.id ?? null;
}

function matchTitle(match: SearchMatch): string {
  return match.title;
}

export function Welcome(props: WelcomeProps): React.ReactElement {
  const { theme, onToggleTheme, onOpen } = props;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);
  const timer = useRef<number | null>(null);

  const clearTimer = (): void => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  const openSoon = (
    packId: string,
    programId: string,
    note: string,
  ): void => {
    clearTimer();
    setStatus({ tone: "matched", text: note });
    timer.current = window.setTimeout(() => {
      timer.current = null;
      onOpen(packId, programId, note);
    }, 350);
  };

  const submit = (): void => {
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      setStatus({ tone: "none", text: "Type a topic to search the verified programs." });
      return;
    }
    const result = search(trimmed);
    if (result.kind === "program") {
      openSoon(result.packId, result.programId, `Matched ${result.title}.`);
      return;
    }
    if (result.kind === "pack") {
      const programId = matchProgramId(result);
      if (programId !== null) {
        openSoon(result.packId, programId, `Matched ${result.title}.`);
        return;
      }
      setStatus({
        tone: "none",
        text: `No verified program for ${result.title} yet.`,
      });
      return;
    }

    const closest = result.closest;
    if (closest === null) {
      setStatus({
        tone: "none",
        text: "No verified program for that yet. Try arrays, graphs, scheduling, paging, B+ tree or concurrency.",
      });
      return;
    }
    const closestProgram = matchProgramId(closest);
    setStatus({
      tone: "closest",
      text: `No verified program for that yet. Closest: ${matchTitle(closest)}.`,
      ...(closestProgram === null
        ? {}
        : {
            closest: {
              packId: closest.packId,
              programId: closestProgram,
              title: matchTitle(closest),
            },
          }),
    });
  };

  const summaries = allPackSummaries();
  const ready = summaries.filter((summary) => summary.status === "ready");
  const soon = summaries.filter((summary) => summary.status === "soon");
  const programCount = ready.reduce((count, summary) => {
    const pack = getPack(summary.id);
    return count + (pack?.programs.length ?? 0);
  }, 0);

  return (
    <main className="welcome">
      <header className="welcome-header">
        <div className="welcome-brand">
          <span className="wordmark">
            <span className="wordmark-mark" aria-hidden>
              <GitBranch size={12} strokeWidth={1.5} />
            </span>
            TraceViz
          </span>
          <span className="welcome-brand-note">Verified algorithm workbench</span>
        </div>
        <div className="topbar-group">
          <button
            type="button"
            className="button"
            data-variant="quiet"
            onClick={() =>
              openSoon("arrays", "bubble_sort", "Matched Bubble Sort.")
            }
          >
            Open example
            <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
          </button>
          <IconButton
            label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            onClick={onToggleTheme}
          >
            {theme === "dark" ? (
              <Sun size={16} strokeWidth={1.5} aria-hidden />
            ) : (
              <Moon size={16} strokeWidth={1.5} aria-hidden />
            )}
          </IconButton>
        </div>
      </header>

      <section className="welcome-main" aria-labelledby="welcome-title">
        <div className="welcome-inner">
          <div className="welcome-intro">
            <p className="welcome-kicker">Deterministic trace · independent oracle</p>
            <h1 id="welcome-title" className="welcome-title">
              Change a step.
              <br />
              See where the run splits.
            </h1>
            <p className="welcome-sub">
              Fork a value or a decision, edit the algorithm, or open a systems
              topic. Every branch keeps a real prefix and is judged by an
              independent oracle. The video presents the trace; it never decides
              correctness.
            </p>
            <form
              className="welcome-form"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <input
                className="welcome-input"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  clearTimer();
                  setStatus(null);
                }}
                placeholder="Search a topic or program"
                aria-label="Search a topic or program"
                autoComplete="off"
                autoFocus
              />
              <IconButton label="Open topic" type="submit">
                <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
              </IconButton>
            </form>
            <p className="welcome-hint">
              <CornerDownLeft size={12} strokeWidth={1.5} aria-hidden />
              Press Enter. Everything you see is replay-verified.
            </p>
            <div
              className="status-line"
              data-tone={status?.tone ?? "none"}
              role="status"
              aria-live="polite"
            >
              {status === null ? null : (
                <>
                  <span>{status.text}</span>
                  {status.closest === undefined ? null : (
                    <button
                      type="button"
                      className="closest-action"
                      onClick={() =>
                        openSoon(
                          status.closest?.packId ?? "",
                          status.closest?.programId ?? "",
                          `Closest match: ${status.closest?.title ?? ""}.`,
                        )
                      }
                    >
                      Open closest
                    </button>
                  )}
                </>
              )}
            </div>
            <p className="welcome-meta">
              Reference · oracle-checked · offline · exportable
            </p>
            <button
              type="button"
              className="why-link"
              onClick={() => setWhyOpen(true)}
            >
              Why this is different
              <ArrowRight size={13} strokeWidth={1.5} aria-hidden />
            </button>
          </div>

          <div className="topic-index" aria-label="Topic index">
            <div className="index-head">
              <span>Topics</span>
              <span>
                {ready.length} packs · {programCount} programs
              </span>
            </div>
            <div className="index-groups">
              {ready.map((summary) => {
                const pack = getPack(summary.id);
                if (pack === undefined) {
                  return null;
                }
                return (
                  <section className="index-group" key={summary.id}>
                    <header className="index-group-head">
                      <span className="index-dot" data-pack={summary.id} aria-hidden />
                      <h2 className="index-group-title">{pack.title}</h2>
                      <span className="index-group-count">
                        {pack.programs.length}
                      </span>
                    </header>
                    <div className="index-rows">
                      {pack.programs.map((program) => (
                        <button
                          type="button"
                          className="topic-row"
                          key={program.id}
                          onClick={() =>
                            openSoon(
                              pack.id,
                              program.id,
                              `Matched ${program.title}.`,
                            )
                          }
                        >
                          <span>{program.title}</span>
                          <ChevronRight size={14} strokeWidth={1.5} aria-hidden />
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}
              {soon.length === 0 ? null : (
                <section className="index-group index-soon">
                  <header className="index-group-head">
                    <span className="index-dot" data-pack="trees" aria-hidden />
                    <h2 className="index-group-title">Coming later</h2>
                    <span className="index-group-count">{soon.length}</span>
                  </header>
                  <div className="index-rows">
                    {soon.map((summary) => (
                      <button
                        type="button"
                        className="topic-row"
                        key={summary.id}
                        disabled
                        title="No verified program for this pack yet"
                      >
                        <span>{summary.title}</span>
                        <span className="topic-row-soon">soon</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </section>
      <WhyDialog open={whyOpen} onOpenChange={setWhyOpen} />
    </main>
  );
}
