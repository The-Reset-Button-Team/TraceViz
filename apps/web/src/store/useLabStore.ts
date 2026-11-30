import {
  ALGORITHM_IDS,
  ALGORITHM_REGISTRY,
  type AlgorithmId,
} from "@traceviz/algos";
import {
  eventSignature,
  gradeBugStep,
  gradeMove,
  gradePrediction,
  type GradeResult,
  type Trace,
  type TraceEvent,
  type ValidatedTrace,
} from "@traceviz/core";
import { create } from "zustand";
import { t } from "../i18n/en";
import { createBugHunt, type BugHunt } from "../lib/bug-hunt";
import {
  generateFromText,
  initialInputText,
  runFromText,
  runFromTrace,
} from "../lib/trace";
import { validateInWorker } from "../lib/validator-client";
import { useAuthStore } from "./useAuthStore";

const VALIDATOR_WORKER_THRESHOLD = 250;

export type Mode = "watch" | "predict" | "simulate" | "bug-hunt";

export type Prediction = {
  expected: TraceEvent;
  chosen: TraceEvent;
  result: GradeResult;
};

export type BugHuntSession = BugHunt & {
  suspectSeq: number;
  result: GradeResult | null;
};

export type Score = {
  correct: number;
  total: number;
};

export type MoveFeedback = {
  exact: boolean;
  message: string;
};

export type LabState = {
  algorithmId: AlgorithmId;
  inputText: string;
  trace: Trace | null;
  validated: ValidatedTrace | null;
  error: string | null;
  validating: boolean;
  mode: Mode;
  cursor: number;
  playing: boolean;
  speed: number;
  prediction: Prediction | null;
  score: Score;
  bugHunt: BugHuntSession | null;
  inspectedSeq: number | null;
  selectedIndices: number[];
  simulateScore: Score;
  lastMove: MoveFeedback | null;
  attemptHistory: Array<{ seq: number; correct: boolean }>;
  init: () => void;
  selectAlgorithm: (id: AlgorithmId) => void;
  setInputText: (text: string) => void;
  run: () => void;
  setMode: (mode: Mode) => void;
  setCursor: (cursor: number) => void;
  next: () => void;
  previous: () => void;
  togglePlay: () => void;
  setSpeed: (speed: number) => void;
  makePrediction: (choice: TraceEvent) => void;
  advancePrediction: () => void;
  newBugHunt: () => void;
  submitBugHunt: () => void;
  inspectEvent: (seq: number | null) => void;
  toggleIndex: (index: number) => void;
  clearSelection: () => void;
  performMove: (move: TraceEvent) => void;
};

const initialAlgorithm: AlgorithmId =
  ALGORITHM_IDS[0] ?? "bubble_sort";

let bugSeed = 1;

function maxCursor(trace: Trace | null, mode: Mode): number {
  if (trace === null) {
    return 0;
  }
  return mode === "bug-hunt"
    ? Math.max(0, trace.events.length - 1)
    : trace.events.length;
}

function clampCursor(trace: Trace | null, mode: Mode, cursor: number): number {
  const max = maxCursor(trace, mode);
  return Math.max(0, Math.min(max, Math.floor(cursor)));
}

function resetSession(): Pick<
  LabState,
  | "cursor"
  | "playing"
  | "prediction"
  | "bugHunt"
  | "score"
  | "inspectedSeq"
  | "selectedIndices"
  | "simulateScore"
  | "lastMove"
  | "attemptHistory"
> {
  return {
    cursor: 0,
    playing: false,
    prediction: null,
    bugHunt: null,
    score: { correct: 0, total: 0 },
    inspectedSeq: null,
    selectedIndices: [],
    simulateScore: { correct: 0, total: 0 },
    lastMove: null,
    attemptHistory: [],
  };
}

export const useLabStore = create<LabState>((set, get) => ({
  algorithmId: initialAlgorithm,
  inputText: initialInputText(initialAlgorithm),
  trace: null,
  validated: null,
  error: null,
  validating: false,
  mode: "watch",
  cursor: 0,
  playing: false,
  speed: 1,
  prediction: null,
  score: { correct: 0, total: 0 },
  bugHunt: null,
  inspectedSeq: null,
  selectedIndices: [],
  simulateScore: { correct: 0, total: 0 },
  lastMove: null,
  attemptHistory: [],

  init: () => {
    const state = get();
    if (state.trace !== null || state.error !== null) {
      return;
    }
    state.selectAlgorithm(state.algorithmId);
  },

  selectAlgorithm: (id) => {
    const text = initialInputText(id);
    const result = runFromText(id, text);
    set({
      algorithmId: id,
      inputText: text,
      mode: "watch",
      ...resetSession(),
      ...(result.ok
        ? {
            trace: result.trace,
            validated: result.validated,
            error: null,
          }
        : {
            trace: null,
            validated: null,
            error: result.error,
          }),
    });
  },

  setInputText: (text) => {
    set({ inputText: text });
  },

  run: () => {
    const { algorithmId, inputText } = get();
    const generated = generateFromText(algorithmId, inputText);
    if (!generated.ok) {
      set({
        trace: null,
        validated: null,
        error: generated.error,
        validating: false,
        ...resetSession(),
      });
      return;
    }

    const trace = generated.trace;
    const apply = (result: ReturnType<typeof runFromTrace>): void => {
      if (!result.ok) {
        set({
          trace: null,
          validated: null,
          error: result.error,
          validating: false,
          ...resetSession(),
        });
        return;
      }
      set({
        trace: result.trace,
        validated: result.validated,
        error: null,
        validating: false,
        ...resetSession(),
      });
      if (get().mode === "bug-hunt") {
        get().newBugHunt();
      }
    };

    if (trace.events.length >= VALIDATOR_WORKER_THRESHOLD) {
      const pending = validateInWorker(algorithmId, trace);
      if (pending !== null) {
        set({ validating: true });
        void pending.then(apply);
        return;
      }
    }

    apply(runFromTrace(algorithmId, trace));
  },

  setMode: (mode) => {
    const state = get();
    set({
      mode,
      ...resetSession(),
    });
    if (mode === "bug-hunt") {
      state.newBugHunt();
    }
  },

  setCursor: (cursor) => {
    const state = get();
    if (state.trace === null) {
      return;
    }
    const next = clampCursor(state.trace, state.mode, cursor);
    set({
      cursor: next,
      playing: false,
      prediction: null,
      selectedIndices: [],
      lastMove: null,
      ...(state.bugHunt === null
        ? {}
        : {
            bugHunt: {
              ...state.bugHunt,
              suspectSeq: next,
              result: null,
            },
          }),
    });
  },

  next: () => {
    const state = get();
    if (state.trace === null) {
      return;
    }
    if (state.prediction !== null) {
      state.advancePrediction();
      return;
    }
    if (
      (state.mode === "predict" || state.mode === "simulate") &&
      state.cursor < state.trace.events.length
    ) {
      return;
    }
    const next = clampCursor(
      state.trace,
      state.mode,
      state.cursor + 1,
    );
    const bugHunt =
      state.bugHunt === null
        ? null
        : { ...state.bugHunt, suspectSeq: next, result: null };
    set({ cursor: next, prediction: null, bugHunt });
  },

  previous: () => {
    const state = get();
    if (state.trace === null) {
      return;
    }
    const next = clampCursor(
      state.trace,
      state.mode,
      state.cursor - 1,
    );
    const bugHunt =
      state.bugHunt === null
        ? null
        : { ...state.bugHunt, suspectSeq: next, result: null };
    set({
      cursor: next,
      playing: false,
      prediction: null,
      selectedIndices: [],
      lastMove: null,
      bugHunt,
    });
  },

  togglePlay: () => {
    const state = get();
    if (state.mode !== "watch" || state.trace === null) {
      return;
    }
    if (state.playing) {
      set({ playing: false });
      return;
    }
    const atEnd = state.cursor >= state.trace.events.length;
    set({
      playing: true,
      cursor: atEnd ? 0 : state.cursor,
    });
  },

  setSpeed: (speed) => {
    set({ speed: Math.max(0.25, Math.min(4, speed)) });
  },

  makePrediction: (choice) => {
    const state = get();
    if (
      state.trace === null ||
      state.validated === null ||
      state.mode !== "predict" ||
      state.prediction !== null
    ) {
      return;
    }
    const expected = state.trace.events[state.cursor];
    if (expected === undefined) {
      return;
    }
    const result = gradePrediction(expected, choice);
    useAuthStore.getState().recordAttempt({
      algorithm: state.algorithmId,
      traceHash: state.validated.hash,
      traceEventCount: state.trace.events.length,
      mode: "predict",
      seq: expected.seq,
      eventType: expected.type,
      chosen: choice,
      correct: result.correct,
      latencyMs: 0,
    });
    set({
      prediction: { expected, chosen: choice, result },
      score: {
        correct: state.score.correct + (result.correct ? 1 : 0),
        total: state.score.total + 1,
      },
      attemptHistory: [
        ...state.attemptHistory,
        { seq: expected.seq, correct: result.correct },
      ],
    });
  },

  advancePrediction: () => {
    const state = get();
    if (state.trace === null || state.prediction === null) {
      return;
    }
    set({
      cursor: Math.min(state.trace.events.length, state.cursor + 1),
      prediction: null,
    });
  },

  newBugHunt: () => {
    const state = get();
    if (state.trace === null || state.validated === null) {
      return;
    }
    const algorithm = ALGORITHM_REGISTRY[state.algorithmId];
    const hunt = createBugHunt(
      state.trace,
      algorithm.invariants,
      bugSeed,
    );
    bugSeed += 1;
    if (hunt === null) {
      set({ bugHunt: null });
      return;
    }
    set({
      bugHunt: { ...hunt, suspectSeq: 0, result: null },
      cursor: 0,
      playing: false,
      prediction: null,
      selectedIndices: [],
      lastMove: null,
    });
  },

  submitBugHunt: () => {
    const state = get();
    if (state.bugHunt === null || state.bugHunt.result !== null) {
      return;
    }
    const result = gradeBugStep(
      state.bugHunt.targetSeq,
      state.bugHunt.suspectSeq,
    );
    const targetEvent = state.bugHunt.trace.events[state.bugHunt.targetSeq];
    if (targetEvent && state.validated) {
      useAuthStore.getState().recordAttempt({
        algorithm: state.algorithmId,
        traceHash: state.validated.hash,
        traceEventCount: state.bugHunt.trace.events.length,
        mode: "bug_hunt",
        seq: state.bugHunt.targetSeq,
        eventType: targetEvent.type,
        chosen: { suspectSeq: state.bugHunt.suspectSeq },
        correct: result.correct,
        latencyMs: 0,
      });
    }
    set({
      bugHunt: { ...state.bugHunt, result },
    });
  },

  inspectEvent: (seq) => {
    set({ inspectedSeq: seq });
  },

  toggleIndex: (index) => {
    const state = get();
    if (state.mode !== "simulate") {
      return;
    }
    if (state.selectedIndices.includes(index)) {
      set({
        selectedIndices: state.selectedIndices.filter(
          (value) => value !== index,
        ),
      });
      return;
    }
    if (state.selectedIndices.length >= 2) {
      set({ selectedIndices: [index] });
      return;
    }
    set({ selectedIndices: [...state.selectedIndices, index] });
  },

  clearSelection: () => {
    set({ selectedIndices: [] });
  },

  performMove: (move) => {
    const state = get();
    if (
      state.trace === null ||
      state.validated === null ||
      state.mode !== "simulate"
    ) {
      return;
    }
    const expected = state.trace.events[state.cursor];
    const current = state.validated.frames[state.cursor];
    if (expected === undefined || current === undefined) {
      return;
    }
    const applied = gradeMove(current, move);
    const exact =
      applied.ok && eventSignature(move) === eventSignature(expected);
    useAuthStore.getState().recordAttempt({
      algorithm: state.algorithmId,
      traceHash: state.validated.hash,
      traceEventCount: state.trace.events.length,
      mode: "simulate",
      seq: expected.seq,
      eventType: expected.type,
      chosen: move,
      correct: exact,
      latencyMs: 0,
    });
    if (!exact) {
      set({
        lastMove: {
          exact: false,
          message: applied.ok ? t.notNext : applied.error,
        },
        simulateScore: {
          correct: state.simulateScore.correct,
          total: state.simulateScore.total + 1,
        },
        attemptHistory: [
          ...state.attemptHistory,
          { seq: expected.seq, correct: false },
        ],
      });
      return;
    }
    set({
      cursor: state.cursor + 1,
      selectedIndices: [],
      lastMove: {
        exact: true,
        message: t.exactMove,
      },
      simulateScore: {
        correct: state.simulateScore.correct + 1,
        total: state.simulateScore.total + 1,
      },
      attemptHistory: [
        ...state.attemptHistory,
        { seq: expected.seq, correct: true },
      ],
    });
  },
}));
