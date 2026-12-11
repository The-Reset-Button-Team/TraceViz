import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactElement } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Code2,
  GitBranch,
  HelpCircle,
  Info,
  Maximize2,
  Minimize2,
  Moon,
  PanelRight,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun,
  X,
} from "lucide-react";
import { CINEMA_SPEEDS, cinemaConfig } from "../cinema";
import type { CinemaSpeed } from "../cinema";
import { parse } from "../lang";
import type { ParseError } from "../lang";
import { canonicalJson } from "../vta";
import { formatValue } from "../fork";
import type { PredictionAnswer, PredictionQuestion } from "../learn";
import { LaneStage } from "../render";
import { defaultStorage, loadStudyState } from "../study";
import type { StudyState } from "../study";
import { CinemaPane } from "./CinemaPane";
import { GuideBar } from "./GuideBar";
import { HelpDialog } from "./HelpDialog";
import { Inspector } from "./Inspector";
import { NarrationBar } from "./NarrationBar";
import { RecursionStrip } from "./RecursionStrip";
import { StudyBar } from "./StudyBar";
import { StudyPanel } from "./StudyPanel";
import { Timeline } from "./Timeline";
import { CodeEditor } from "./CodeEditor";
import { WhyDialog } from "./WhyDialog";
import { ForkPopover } from "./ForkPopover";
import type { ForkRunOutcome } from "./ForkPopover";
import { Button, IconButton, TrustBadge } from "./ui";
import { useCompactLayout, usePrefersReducedMotion } from "./hooks";
import { useFullscreenToggle } from "./useFullscreenToggle";
import {
  studyModeFromEnv,
  studySaltFromEnv,
} from "./cinema-session";
import {
  allProgramChoices,
  compactInput,
  createSession,
  currentRun,
  divergenceSeq,
  eventForCursor,
  exampleInput,
  forkSession,
  gradeForkPrediction,
  inputTextFor,
  laneEventCount,
  parseInputText,
  runSource,
  selectRun as selectRunSession,
  splitSeq,
  withInput,
  type Session,
} from "./run-session";
import type { Theme } from "./theme";

export type WorkbenchProps = {
  readonly initialPackId: string;
  readonly initialProgramId: string;
  readonly initialNote: string;
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
  readonly onBack: () => void;
};

type GuideProgress = { run: boolean; fork: boolean; edit: boolean };

const GUIDE_KEY = "traceviz.guide.dismissed";

type ChoiceGroup = {
  readonly packId: string;
  readonly packTitle: string;
  readonly programs: Array<{ readonly id: string; readonly title: string }>;
};

function groupChoices(): ChoiceGroup[] {
  const groups: ChoiceGroup[] = [];
  for (const choice of allProgramChoices()) {
    let group = groups.find((candidate) => candidate.packId === choice.packId);
    if (group === undefined) {
      group = { packId: choice.packId, packTitle: choice.packTitle, programs: [] };
      groups.push(group);
    }
    group.programs.push({ id: choice.program.id, title: choice.program.title });
  }
  return groups;
}

function failureSentence(session: Session): string | null {
  return session.failure === null ? null : session.failure.sentence;
}

export function Workbench(props: WorkbenchProps): ReactElement {
  const { initialPackId, initialProgramId, initialNote, theme, onToggleTheme, onBack } =
    props;
  const [session, setSession] = useState<Session>(() =>
    createSession({
      packId: initialPackId,
      programId: initialProgramId,
      statusNote: initialNote,
    }),
  );
  const [source, setSource] = useState(session.source);
  const [inputText, setInputText] = useState(session.inputText);
  const [cursor, setCursor] = useState(() =>
    Math.min(3, laneEventCount(session)),
  );
  const [playing, setPlaying] = useState(false);
  const [parseError, setParseError] = useState<ParseError | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [showInspector, setShowInspector] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const [present, setPresent] = useState(false);
  const [stageView, setStageView] = useState<"diagram" | "cinema" | "split">(
    "diagram",
  );
  const [editorSheet, setEditorSheet] = useState(false);
  const [inspectorSheet, setInspectorSheet] = useState(false);
  const [guideDismissed, setGuideDismissed] = useState(() => {
    if (typeof window === "undefined") {
      return false;
    }
    return window.localStorage.getItem(GUIDE_KEY) === "dismissed";
  });
  const [progress, setProgress] = useState<GuideProgress>({
    run: false,
    fork: false,
    edit: false,
  });
  const [forkOpen, setForkOpen] = useState(false);
  const [forkSeq, setForkSeq] = useState(0);
  const [forkRatio, setForkRatio] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [speed, setSpeed] = useState<CinemaSpeed>(0.25);
  const [motionSpeed, setMotionSpeed] = useState(1);
  const diagramFs = useFullscreenToggle();
  const compact = useCompactLayout();
  const reducedMotion = usePrefersReducedMotion();
  const cinema = useMemo(() => cinemaConfig(), []);
  const cinemaEnabled = cinema.enabled;
  const studyMode = useMemo(
    () => studyModeFromEnv(import.meta.env),
    [],
  );
  const studySalt = useMemo(() => studySaltFromEnv(import.meta.env), []);
  const [studyStorage] = useState(() => defaultStorage());
  const [studyState, setStudyState] = useState<StudyState>(() =>
    loadStudyState(studyStorage),
  );
  const [studyOpen, setStudyOpen] = useState(false);

  const run = currentRun(session);
  const dataEdited = run.overrides.some((override) => override.kind === "data");
  const eventCount = laneEventCount(session);
  const split = splitSeq(session);
  const divergence = divergenceSeq(session);
  const hasChallenger =
    session.currentId !== session.tree.rootId ||
    divergence !== null ||
    split !== null ||
    dataEdited ||
    run.program !== session.baseline.program;
  const failureSeq =
    session.checks !== null && !session.checks.ok
      ? session.checks.error.seq ?? null
      : run.failure?.seq ?? null;
  const stepLine = eventForCursor(session, cursor)?.event.source_ref?.line ?? null;
  const hasCalls = run.events.some(
    (event) => event.type === "call" || event.type === "return",
  );
  const showRecursion =
    session.pack.template === "ArrayRow" &&
    cursor > 0 &&
    (hasCalls || session.program.rangeParams !== undefined);
  const choices = groupChoices();

  useEffect(() => {
    const count = laneEventCount(session);
    setCursor((current) => Math.max(0, Math.min(current, count)));
  }, [session]);

  useEffect(() => {
    if (playing && cursor >= eventCount) {
      setPlaying(false);
    }
  }, [playing, cursor, eventCount]);

  useEffect(() => {
    if (!playing || cinemaEnabled) {
      return;
    }
    const delay = Math.max(40, Math.round(170 / speed));
    const timer = window.setInterval(() => {
      setCursor((current) => Math.min(current + 1, laneEventCount(session)));
    }, delay);
    return () => window.clearInterval(timer);
  }, [playing, session, cinemaEnabled, speed]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const inEditor = target?.closest(".cm-editor") !== null;
      const inField =
        target?.closest(
          "input, textarea, select, [contenteditable='true'], .cm-editor",
        ) !== null;
      const onControl =
        target?.closest("button, a, [role='tab']") !== null;
      const onTab = target?.closest("[role='tab']") !== null;

      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        if (inEditor) {
          return;
        }
        event.preventDefault();
        runCode();
        return;
      }
      if (event.key === "Escape") {
        setForkOpen(false);
        setHelpOpen(false);
        setWhyOpen(false);
        setPresent(false);
        setEditorSheet(false);
        setInspectorSheet(false);
        return;
      }
      if (inField) {
        return;
      }
      if (event.key === " " && !onControl) {
        event.preventDefault();
        togglePlay();
        return;
      }
      if (event.key === "ArrowLeft") {
        if (onTab) {
          return;
        }
        event.preventDefault();
        seek(cursor - 1);
        return;
      }
      if (event.key === "ArrowRight") {
        if (onTab) {
          return;
        }
        event.preventDefault();
        seek(cursor + 1);
        return;
      }
      if (event.key === "f" || event.key === "F") {
        event.preventDefault();
        openForkAtCursor();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function seek(next: number): void {
    setPlaying(false);
    setCursor(Math.max(0, Math.min(laneEventCount(session), next)));
  }

  /** Clock ticks move the shared cursor without pausing the transport. */
  function seekFromClock(next: number): void {
    setCursor(Math.max(0, Math.min(laneEventCount(session), next)));
    setProgress((current) => ({ ...current, run: true }));
  }

  function changeSpeed(next: CinemaSpeed): void {
    setSpeed(next);
    setAnnouncement(`Playback speed ${String(next)}x.`);
  }

  function changeMotion(next: number): void {
    setMotionSpeed(next);
    setAnnouncement(`Animation motion ${String(next)}x.`);
  }

  function togglePlay(): void {
    if (!playing && cursor >= eventCount) {
      setCursor(0);
    }
    setPlaying(!playing);
    setProgress((current) => ({ ...current, run: true }));
  }

  function onFirst(): void {
    seek(0);
    setProgress((current) => ({ ...current, run: true }));
  }

  function onLast(): void {
    seek(laneEventCount(session));
    setProgress((current) => ({ ...current, run: true }));
  }

  function onStep(delta: number): void {
    seek(cursor + delta);
    setProgress((current) => ({ ...current, run: true }));
  }

  function handleSourceChange(next: string): void {
    setSource(next);
    const parsed = parse(next);
    setParseError(parsed.ok ? null : parsed.error);
    setProgress((current) => ({
      ...current,
      edit: current.edit || next !== session.program.source,
    }));
  }

  function runCode(): void {
    const parsed = parse(source);
    if (!parsed.ok) {
      setParseError(parsed.error);
      setAnnouncement(
        `Parse error on line ${String(parsed.error.line)}, column ${String(
          parsed.error.column,
        )}.`,
      );
      return;
    }
    setParseError(null);
    const parsedInput = parseInputText(session.pack, inputText, session.input);
    if (!parsedInput.ok) {
      setInputError(parsedInput.message);
      setAnnouncement(parsedInput.message);
      return;
    }
    setInputError(null);
    const inputChanged =
      canonicalJson(parsedInput.input) !== canonicalJson(session.input);
    const sourceChanged = source !== session.source;
    setProgress((current) => ({ ...current, run: true }));

    if (!inputChanged && !sourceChanged) {
      setCursor(0);
      setPlaying(true);
      setAnnouncement("Playing the verified trace.");
      return;
    }

    try {
      const next = inputChanged
        ? withInput(session, parsedInput.input, source)
        : runSource(session, source);
      setSession(next);
      setSource(next.source);
      setInputText(next.inputText);
      const divergenceAt = divergenceSeq(next);
      setCursor(
        divergenceAt === null
          ? 0
          : Math.min(divergenceAt + 1, laneEventCount(next)),
      );
      // Cinema rebuilds the challenger manifest and resumes both lanes once
      // the first segments are ready; the SVG clock follows the same state.
      setPlaying(cinemaEnabled);
      setProgress((current) => ({
        ...current,
        edit: current.edit || next.source !== next.program.source,
      }));
      setAnnouncement(`Challenger ${next.label}.`);
    } catch (error) {
      setAnnouncement(
        error instanceof Error ? error.message : "The run did not start.",
      );
    }
  }

  function focusEditor(): void {
    if (compact) {
      setEditorSheet(true);
      window.setTimeout(() => {
        document.querySelector<HTMLElement>(".sheet .cm-content")?.focus();
      }, 60);
      return;
    }
    document.querySelector<HTMLElement>(".editor-pane .cm-content")?.focus();
  }

  function resetInput(): void {
    setInputText(inputTextFor(session.pack.id, exampleInput(session.pack, session.program)));
    setInputError(null);
  }

  function openFork(seq: number, ratio: number): void {
    if (seq < 0 || seq >= run.events.length) {
      setAnnouncement("Choose a step with an event to fork.");
      return;
    }
    setPlaying(false);
    setForkSeq(seq);
    setForkRatio(ratio);
    setForkOpen(true);
    setProgress((current) => ({ ...current, fork: true }));
  }

  function openForkAtCursor(): void {
    const seq = cursor - 1;
    if (seq < 0) {
      setAnnouncement("Step forward to a decision, then fork.");
      return;
    }
    const count = Math.max(eventCount, 1);
    openFork(seq, (seq + 1) / count);
  }

  function handleFork(
    seq: number,
    edit: Parameters<typeof forkSession>[2],
    question: PredictionQuestion,
    answer: PredictionAnswer,
  ): ForkRunOutcome {
    try {
      const next = forkSession(session, seq, edit);
      const grade = gradeForkPrediction(question, answer, next);
      const divergenceAt = divergenceSeq(next);
      const count = laneEventCount(next);
      const target =
        divergenceAt === null
          ? Math.min(seq + 1, count)
          : Math.min(divergenceAt + 1, count);
      const forkPoint = currentRun(next).parent?.seq;
      setSession(next);
      setInputText(next.inputText);
      // Cinema seeks to the step before the fork, then resumes both lanes
      // together once the divergence segment is prefetched.
      setCursor(
        cinemaEnabled && forkPoint !== undefined
          ? Math.max(0, Math.min(forkPoint, count))
          : target,
      );
      setPlaying(cinemaEnabled);
      setProgress((current) => ({ ...current, fork: true }));
      const detail =
        question.kind === "outcome"
          ? grade.actual === true
            ? "The result still passes the reference check."
            : "The result no longer passes the reference check."
          : typeof grade.actual === "number"
            ? `First divergence is at step ${String(grade.actual + 1)}.`
            : "The lanes stay identical.";
      const gradeLine = grade.correct ? "Prediction correct." : "Prediction missed.";
      setAnnouncement(`${gradeLine} ${detail}`);
      return { ok: true, correct: grade.correct, gradeLine, detail };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The fork did not run.";
      setAnnouncement(message);
      return { ok: false, message };
    }
  }

  function handleSelectRun(runId: string): void {
    const next = selectRunSession(session, runId);
    setSession(next);
    setSource(next.source);
    setInputText(next.inputText);
    setForkOpen(false);
    const divergenceAt = divergenceSeq(next);
    setCursor(
      divergenceAt === null ? 0 : Math.min(divergenceAt + 1, laneEventCount(next)),
    );
    setPlaying(false);
    setAnnouncement(`Selected run: ${next.label}.`);
  }

  function switchProgram(value: string): void {
    const [packId, programId] = value.split(":");
    if (packId === undefined || programId === undefined) {
      return;
    }
    const next = createSession({
      packId,
      programId,
      statusNote: "Matched from the program list.",
    });
    setSession(next);
    setSource(next.source);
    setInputText(next.inputText);
    setParseError(null);
    setInputError(null);
    setForkOpen(false);
    setPlaying(false);
    setCursor(Math.min(3, laneEventCount(next)));
    setProgress({ run: false, fork: false, edit: false });
    setAnnouncement(`Opened ${next.program.title}.`);
  }

  function dismissGuide(): void {
    setGuideDismissed(true);
    try {
      window.localStorage.setItem(GUIDE_KEY, "dismissed");
    } catch {
      // Storage is optional; the guide still stays dismissed for this visit.
    }
  }

  const sentence = failureSentence(session);
  const expected = session.failure?.expected;
  const actual = session.failure?.actual;
  const failedCheckInput =
    session.checks !== null && !session.checks.ok
      ? compactInput(session.pack, session.checks.input)
      : null;

  const diagramBlock = (
    <div
      ref={diagramFs.containerRef}
      className="diagram-pane"
      data-testid="diagram-pane"
      data-has-challenger={hasChallenger ? "true" : "false"}
      data-maximized={diagramFs.isMaximized ? "true" : "false"}
      data-fallback-full={diagramFs.fallbackFull ? "true" : "false"}
    >
      <div className="diagram-head">
        <div className="diagram-head-left">
          <span className="diagram-mode-pill">
            {hasChallenger ? "Baseline vs Challenger" : "Base View"}
          </span>
          <span className="diagram-step-pill">
            Step {String(cursor)} / {String(eventCount)}
          </span>
        </div>
        <div className="diagram-head-actions">
          {diagramFs.isMaximized ? (
            <>
              <Button
                variant="quiet"
                onClick={togglePlay}
                ariaLabel={playing ? "Pause animation" : "Play animation"}
              >
                {playing ? (
                  <Pause size={14} strokeWidth={1.75} aria-hidden />
                ) : (
                  <Play size={14} strokeWidth={1.75} aria-hidden />
                )}
                {playing ? "Pause" : "Play"}
              </Button>
              <Button
                variant="quiet"
                onClick={() => onStep(-1)}
                ariaLabel="Previous step"
              >
                <SkipBack size={14} strokeWidth={1.75} aria-hidden />
              </Button>
              <Button
                variant="quiet"
                onClick={() => onStep(1)}
                ariaLabel="Next step"
              >
                <SkipForward size={14} strokeWidth={1.75} aria-hidden />
              </Button>
              <select
                className="control speed-select"
                aria-label="Fullscreen playback speed"
                value={speed}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  const match = CINEMA_SPEEDS.find((candidate) => candidate === next);
                  if (match !== undefined) {
                    changeSpeed(match);
                  }
                }}
              >
                {CINEMA_SPEEDS.map((candidate) => (
                  <option key={candidate} value={candidate}>
                    {candidate}x
                  </option>
                ))}
              </select>
            </>
          ) : null}
          <Button
            variant="quiet"
            onClick={diagramFs.toggleMaximize}
            testId="diagram-fullscreen"
            ariaLabel={
              diagramFs.isMaximized
                ? "Exit fullscreen diagram"
                : "Maximize diagram to fullscreen"
            }
          >
            {diagramFs.isMaximized ? (
              <Minimize2 size={14} strokeWidth={1.75} aria-hidden />
            ) : (
              <Maximize2 size={14} strokeWidth={1.75} aria-hidden />
            )}
            {diagramFs.isMaximized ? "Exit Fullscreen" : "Fullscreen"}
          </Button>
        </div>
      </div>

      <div
        className="stage-lanes"
        data-split={split === null ? "false" : "true"}
        data-has-challenger={hasChallenger ? "true" : "false"}
      >
        <div className="lane-column" data-lane="baseline">
          <div className="lane-scroll">
            <LaneStage
              lane="baseline"
              title={
                hasChallenger && dataEdited
                  ? "Baseline · Before edit"
                  : "Baseline"
              }
              run={session.baseline}
              seq={cursor}
              template={session.pack.template}
              reducedMotion={reducedMotion}
            />
          </div>
        </div>
        {hasChallenger ? (
          <div className="lane-column lane-challenger" data-lane="challenger">
            <div className="lane-scroll">
              <LaneStage
                lane="challenger"
                title={dataEdited ? "Challenger · Edited input" : "Challenger"}
                run={run}
                seq={cursor}
                template={session.pack.template}
                reducedMotion={reducedMotion}
              />
            </div>
          </div>
        ) : null}
      </div>

      {showRecursion ? (
        <RecursionStrip
          run={hasChallenger ? run : session.baseline}
          cursor={cursor}
          reducedMotion={reducedMotion}
        />
      ) : null}

      {diagramFs.isMaximized ? (
        <div className="diagram-fs-narration">
          <NarrationBar session={session} cursor={cursor} />
        </div>
      ) : null}
    </div>
  );

  const explainBlock = (
    <>
      <NarrationBar session={session} cursor={cursor} />
      {sentence === null ? null : (
        <div className="failure-banner" role="status">
          <p className="failure-sentence">{sentence}</p>
          {expected === undefined || actual === undefined ? null : (
            <p className="failure-detail">
              Expected {formatValue(expected)}. Actual {formatValue(actual)}.
            </p>
          )}
          {failedCheckInput === null ? null : (
            <p className="failure-detail">
              Failed on check input: {failedCheckInput}
            </p>
          )}
        </div>
      )}
    </>
  );

  const cinemaPane = cinemaEnabled ? (
    <CinemaPane
      session={session}
      theme={theme}
      cursor={cursor}
      eventCount={eventCount}
      playing={playing}
      speed={speed}
      reducedMotion={reducedMotion}
      present={present}
      onSeek={seekFromClock}
      onTogglePlay={togglePlay}
      onStep={onStep}
      onSpeedChange={changeSpeed}
      onPlaybackEnd={() => setPlaying(false)}
      onAnnounce={setAnnouncement}
      onPresent={() => setPresent((current) => !current)}
    />
  ) : null;

  return (
    <main
      className="workbench"
      data-present={present ? "true" : "false"}
      data-stage-view={cinemaEnabled ? stageView : "diagram"}
      style={
        {
          "--motion-scale": String(1 / motionSpeed),
        } as CSSProperties
      }
    >
      <h1 className="sr-only">
        TraceViz Workbench: {session.program.title}
      </h1>
      <header className="topbar">
        <button
          type="button"
          className="wordmark"
          onClick={onBack}
          title="Back to topics"
        >
          <span className="wordmark-mark" aria-hidden>
            <GitBranch size={12} strokeWidth={1.5} />
          </span>
          TraceViz
        </button>

        <select
          className="control"
          value={`${session.pack.id}:${session.program.id}`}
          onChange={(event) => switchProgram(event.target.value)}
          aria-label="Algorithm"
        >
          {choices.map((group) => (
            <optgroup label={group.packTitle} key={group.packId}>
              {group.programs.map((program) => (
                <option
                  key={program.id}
                  value={`${group.packId}:${program.id}`}
                >
                  {program.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        <div className="topbar-group topbar-input-group">
          <input
            className="control input-control"
            value={inputText}
            onChange={(event) => {
              setInputText(event.target.value);
              setInputError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                runCode();
              }
            }}
            aria-label={`Input for ${session.pack.title}`}
            data-invalid={inputError !== null}
            spellCheck={false}
          />
          <IconButton
            label="Reset input to the example"
            onClick={resetInput}
          >
            <RotateCcw size={16} strokeWidth={1.5} aria-hidden />
          </IconButton>
          <Button variant="primary" onClick={runCode}>
            <Play size={14} strokeWidth={1.5} aria-hidden />
            Run
          </Button>
        </div>
        <TrustBadge
          label={session.label}
          zeroEvidence={
            session.source === session.program.source
              ? "Reference code, edited input"
              : "Not checked"
          }
        />

        <span className="topbar-spacer" />

        <IconButton
          label="Why this is different"
          onClick={() => setWhyOpen(true)}
        >
          <Info size={16} strokeWidth={1.5} aria-hidden />
        </IconButton>
        <IconButton
          label={present ? "Exit presentation mode" : "Present the stage"}
          onClick={() => setPresent((current) => !current)}
          pressed={present}
        >
          <Presentation size={16} strokeWidth={1.5} aria-hidden />
        </IconButton>

        {compact ? (
          <>
            <IconButton label="Open code editor" onClick={() => setEditorSheet(true)}>
              <Code2 size={16} strokeWidth={1.5} aria-hidden />
            </IconButton>
            <IconButton
              label="Open inspector"
              onClick={() => setInspectorSheet(true)}
            >
              <PanelRight size={16} strokeWidth={1.5} aria-hidden />
            </IconButton>
          </>
        ) : (
          <IconButton
            label={showInspector ? "Hide inspector" : "Show inspector"}
            onClick={() => setShowInspector((current) => !current)}
            pressed={showInspector}
          >
            <PanelRight size={16} strokeWidth={1.5} aria-hidden />
          </IconButton>
        )}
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
        <IconButton label="Help" onClick={() => setHelpOpen(true)}>
          <HelpCircle size={16} strokeWidth={1.5} aria-hidden />
        </IconButton>
      </header>

      {inputError === null ? null : (
        <div className="input-error" role="alert">
          {inputError}
        </div>
      )}

      {studyMode ? (
        <StudyBar
          state={studyState}
          onOpen={() => setStudyOpen(true)}
          className="study-bar-workbench"
        />
      ) : null}

      <div
        className="workspace"
        data-show-inspector={showInspector ? "true" : "false"}
      >
        <aside className="editor-pane" aria-label="TraceScript editor">
          <div className="pane-head">
            <span className="pane-title">TraceScript</span>
            <span className="run-meta">{session.program.title}</span>
          </div>
          <div className="editor-body">
            <div className="editor-host">
              <CodeEditor
                value={source}
                onChange={handleSourceChange}
                onRun={runCode}
                stepLine={stepLine}
                parseError={parseError}
              />
            </div>
            <div
              className="editor-status"
              data-error={parseError !== null}
              aria-live="polite"
            >
              {parseError === null
                ? "Ctrl/Cmd+Enter runs the challenger."
                : `Line ${String(parseError.line)}, column ${String(
                    parseError.column,
                  )}: ${parseError.message}`}
            </div>
          </div>
        </aside>

        <section
          className="stage-pane"
          aria-label="Two-lane stage"
          data-template={session.pack.template}
        >
          {guideDismissed ? null : (
            <GuideBar
              progress={progress}
              onPlay={togglePlay}
              onFork={openForkAtCursor}
              onEdit={focusEditor}
              onPresent={() => setPresent(true)}
              onDismiss={dismissGuide}
            />
          )}

          <div className="stage-scroll">
            {!cinemaEnabled ? (
              diagramBlock
            ) : (
              <div className="stage-view" data-view={stageView}>
                <div
                  className="stage-view-tabs"
                  role="tablist"
                  aria-label="Stage view"
                >
                  {(
                    [
                      ["diagram", "Diagram"],
                      ["cinema", "Cinema"],
                      ["split", "Split"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      role="tab"
                      aria-selected={stageView === value}
                      className="stage-view-tab"
                      data-active={stageView === value ? "true" : "false"}
                      data-testid={`stage-view-${value}`}
                      onClick={() => setStageView(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="stage-stage">
                  <div className="stage-canvas">{diagramBlock}</div>
                  {cinemaPane}
                </div>
              </div>
            )}
          </div>

          <div className="explain-panel">{explainBlock}</div>

          <Timeline
            cursor={cursor}
            eventCount={eventCount}
            playing={playing}
            splitSeq={split}
            divergenceSeq={divergence}
            failureSeq={failureSeq}
            onSeek={seek}
            onFork={openFork}
            onForkCurrent={openForkAtCursor}
            onTogglePlay={togglePlay}
            onStep={onStep}
            onFirst={onFirst}
            onLast={onLast}
            speed={speed}
            speeds={CINEMA_SPEEDS}
            onSpeedChange={changeSpeed}
            motion={motionSpeed}
            motions={CINEMA_SPEEDS}
            onMotionChange={changeMotion}
          >
            <ForkPopover
              open={forkOpen}
              onOpenChange={setForkOpen}
              anchorLeft={`calc(8px + (100% - 16px) * ${forkRatio})`}
              session={session}
              seq={forkSeq}
              onFork={handleFork}
              onEditCode={() => {
                setForkOpen(false);
                focusEditor();
              }}
            />
          </Timeline>
        </section>

        <aside className="inspector-pane" aria-label="Inspector">
          <div className="pane-head">
            <span className="pane-title">Inspector</span>
            <span className="run-meta">
              {run.events.length} event{run.events.length === 1 ? "" : "s"}
            </span>
          </div>
          <Inspector
            session={session}
            cursor={cursor}
            onSelectRun={handleSelectRun}
          />
        </aside>
      </div>

      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      <WhyDialog open={whyOpen} onOpenChange={setWhyOpen} />

      {studyMode ? (
        <Dialog.Root open={studyOpen} onOpenChange={setStudyOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="dialog-overlay" />
            <Dialog.Content className="sheet sheet-right study-sheet">
              <div className="sheet-head">
                <Dialog.Title className="dialog-title">Study</Dialog.Title>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Close study"
                  >
                    <X size={16} strokeWidth={1.5} aria-hidden />
                  </button>
                </Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">
                Optional local study: consent, tests and progress. The arm label
                stays hidden during the session.
              </Dialog.Description>
              <div className="sheet-body">
                <StudyPanel
                  storage={studyStorage}
                  salt={studySalt}
                  now={() => new Date()}
                  onClose={() => setStudyOpen(false)}
                  onStateChange={setStudyState}
                />
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : null}

      <Dialog.Root open={editorSheet} onOpenChange={setEditorSheet}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="sheet sheet-left">
            <div className="sheet-head">
              <Dialog.Title className="dialog-title">TraceScript</Dialog.Title>
              <span className="topbar-group">
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditorSheet(false);
                    runCode();
                  }}
                >
                  <Play size={14} strokeWidth={1.5} aria-hidden />
                  Run
                </Button>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Close editor"
                  >
                    <X size={16} strokeWidth={1.5} aria-hidden />
                  </button>
                </Dialog.Close>
              </span>
            </div>
            <Dialog.Description className="sr-only">
              Edit the TraceScript program and press Control or Command and Enter
              to run the challenger.
            </Dialog.Description>
            <div className="sheet-body">
              <div className="editor-host">
                <CodeEditor
                  value={source}
                  onChange={handleSourceChange}
                  onRun={runCode}
                  stepLine={stepLine}
                  parseError={parseError}
                />
              </div>
              <div
                className="editor-status"
                data-error={parseError !== null}
                aria-live="polite"
              >
                {parseError === null
                  ? "Ctrl/Cmd+Enter runs the challenger."
                  : `Line ${String(parseError.line)}, column ${String(
                      parseError.column,
                    )}: ${parseError.message}`}
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={inspectorSheet} onOpenChange={setInspectorSheet}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="sheet sheet-right">
            <div className="sheet-head">
              <Dialog.Title className="dialog-title">Inspector</Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close inspector"
                >
                  <X size={16} strokeWidth={1.5} aria-hidden />
                </button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">
              Replay state, the current event, proof details and live runs.
            </Dialog.Description>
            <div className="sheet-body">
              <Inspector
                session={session}
                cursor={cursor}
                onSelectRun={handleSelectRun}
              />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </main>
  );
}
