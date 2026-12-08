import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  CornerDownLeft,
  Cpu,
  Database,
  GitBranch,
  Layers,
  Link2,
  MemoryStick,
  Moon,
  Network,
  Rows3,
  ShieldCheck,
  Sun,
  TreeDeciduous,
  WifiOff,
} from "lucide-react";
import { getPack, allPackSummaries } from "../packs";
import { search } from "../library/search";
import type { SearchMatch } from "../library/search";
import { IconButton } from "./ui";
import type { Theme } from "./theme";
import { WhyDialog } from "./WhyDialog";

const PACK_ICONS: Readonly<Record<string, React.ReactNode>> = {
  arrays: <Rows3 size={14} strokeWidth={1.5} aria-hidden />,
  linked_list: <Link2 size={14} strokeWidth={1.5} aria-hidden />,
  stack_queue: <Layers size={14} strokeWidth={1.5} aria-hidden />,
  graph: <Network size={14} strokeWidth={1.5} aria-hidden />,
  btree: <Database size={14} strokeWidth={1.5} aria-hidden />,
  concurrency: <ArrowLeftRight size={14} strokeWidth={1.5} aria-hidden />,
  os_scheduling: <Cpu size={14} strokeWidth={1.5} aria-hidden />,
  page_replacement: <MemoryStick size={14} strokeWidth={1.5} aria-hidden />,
  trees: <TreeDeciduous size={14} strokeWidth={1.5} aria-hidden />,
};

function packIcon(id: string): React.ReactNode {
  return PACK_ICONS[id] ?? <GitBranch size={14} strokeWidth={1.5} aria-hidden />;
}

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
  return match.kind === "program" ? match.title : match.title;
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
    }, 450);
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
        text: "No verified program for that yet. Try arrays, linked lists, stacks and queues, graphs, OS scheduling, page replacement, B+ tree, or concurrency.",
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

  return (
    <main className="welcome">
      <header className="welcome-header">
        <span className="wordmark">
          <span className="wordmark-mark" aria-hidden>
            <GitBranch size={12} strokeWidth={1.5} />
          </span>
          TraceViz
        </span>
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
          <span className="welcome-eyebrow">
            <span className="welcome-eyebrow-dot" aria-hidden />
            DBMS · OS · Arrays · Graphs
          </span>
          <h1 id="welcome-title" className="welcome-title">
            Change the world.
            <br />
            See where reality splits.
          </h1>
          <p className="welcome-sub">
            Fork any step of a run, edit the algorithm, or switch on a complex
            system. <strong>Independent oracles</strong> judge every branch, and
            the video is never allowed to become the proof.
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
              placeholder="What do you want to learn?"
              aria-label="What do you want to learn?"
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

          <div className="proof-strip" aria-label="What the app guarantees">
            <span className="proof-pill">
              <ShieldCheck size={13} strokeWidth={1.5} aria-hidden />
              Independent oracle
            </span>
            <span className="proof-pill">
              <GitBranch size={13} strokeWidth={1.5} aria-hidden />
              Forkable trace
            </span>
            <span className="proof-pill">
              <WifiOff size={13} strokeWidth={1.5} aria-hidden />
              Works offline
            </span>
            <button
              type="button"
              className="why-action"
              onClick={() => setWhyOpen(true)}
            >
              Why this is different
              <ArrowRight size={13} strokeWidth={1.5} aria-hidden />
            </button>
          </div>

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

          <div className="topic-groups">
            {ready.map((summary) => {
              const pack = getPack(summary.id);
              if (pack === undefined) {
                return null;
              }
              return (
                <div className="pack-group" key={summary.id}>
                  <h2 className="pack-title" data-pack={summary.id}>
                    {packIcon(summary.id)}
                    {pack.title}
                  </h2>
                  <div className="chip-grid">
                    {pack.programs.map((program) => (
                      <button
                        type="button"
                        className="chip"
                        key={program.id}
                        onClick={() =>
                          openSoon(
                            pack.id,
                            program.id,
                            `Matched ${program.title}.`,
                          )
                        }
                      >
                        {program.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {soon.length === 0 ? null : (
              <div className="pack-group">
                <h2 className="pack-title">Coming later</h2>
                <div className="chip-grid">
                  {soon.map((summary) => (
                    <button
                      type="button"
                      className="chip"
                      key={summary.id}
                      disabled
                      data-pack={summary.id}
                      title="No verified program for this pack yet"
                    >
                      {packIcon(summary.id)}
                      {summary.title}
                      <span className="chip-soon">soon</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
      <WhyDialog open={whyOpen} onOpenChange={setWhyOpen} />
    </main>
  );
}
