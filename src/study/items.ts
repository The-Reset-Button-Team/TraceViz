/**
 * Fixed item bank for the local study. Four topics (arrays, linked list,
 * stack/queue, graph), three multiple-choice items each. Items are rendered by
 * phase: pre uses item 1, post item 2, delayed item 3 per topic. Grading is an
 * exact choice-id comparison — no LLM, no fuzzy matching.
 */

import {
  MS_PER_DAY,
  STUDY_DELAYED_DAYS,
  type StudyPhase,
  type StudyTestResult,
  type TestItemResult,
} from "./types";

export { STUDY_DELAYED_DAYS } from "./types";

export const STUDY_TOPICS = [
  "arrays",
  "linked_list",
  "stack_queue",
  "graph",
] as const;
export type StudyTopic = (typeof STUDY_TOPICS)[number];

export type StudyChoice = {
  readonly id: string;
  readonly label: string;
};

export type StudyItem = {
  readonly id: string;
  readonly topic: StudyTopic;
  readonly prompt: string;
  readonly choices: readonly StudyChoice[];
  /** Choice id of the single correct answer. */
  readonly answer: string;
};

function freezeItem(item: StudyItem): StudyItem {
  return Object.freeze({
    ...item,
    choices: Object.freeze(item.choices.map((choice) => Object.freeze({ ...choice }))),
  });
}

export const ITEM_BANK: readonly StudyItem[] = Object.freeze([
  // ---------------------------------------------------------------- arrays
  freezeItem({
    id: "arrays-1",
    topic: "arrays",
    prompt:
      "In one left-to-right pass of bubble sort over [4, 2, 7, 1], what is the array afterwards?",
    choices: [
      { id: "a", label: "[4, 2, 1, 7]" },
      { id: "b", label: "[2, 4, 1, 7]" },
      { id: "c", label: "[1, 2, 4, 7]" },
      { id: "d", label: "[2, 4, 7, 1]" },
    ],
    answer: "b",
  }),
  freezeItem({
    id: "arrays-2",
    topic: "arrays",
    prompt:
      "Binary search on the sorted array [1, 3, 5, 7, 9] looks for the value 7. How many comparisons does it make?",
    choices: [
      { id: "a", label: "1" },
      { id: "b", label: "2" },
      { id: "c", label: "3" },
      { id: "d", label: "4" },
    ],
    answer: "b",
  }),
  freezeItem({
    id: "arrays-3",
    topic: "arrays",
    prompt:
      "The array [9, 4, 6, 2] is fully sorted in ascending order. Which value is at index 1?",
    choices: [
      { id: "a", label: "4" },
      { id: "b", label: "6" },
      { id: "c", label: "2" },
      { id: "d", label: "9" },
    ],
    answer: "a",
  }),

  // ----------------------------------------------------------- linked list
  freezeItem({
    id: "linked_list-1",
    topic: "linked_list",
    prompt:
      "A new node is inserted at the head of a singly linked list. How many existing nodes' next pointers change?",
    choices: [
      { id: "a", label: "0" },
      { id: "b", label: "1" },
      { id: "c", label: "2" },
      { id: "d", label: "Every node" },
    ],
    answer: "a",
  }),
  freezeItem({
    id: "linked_list-2",
    topic: "linked_list",
    prompt:
      "To remove the tail node of a singly linked list with at least two nodes, which node must you reach first?",
    choices: [
      { id: "a", label: "The tail node" },
      { id: "b", label: "The node immediately before the tail" },
      { id: "c", label: "The head node" },
      { id: "d", label: "The last node visited by a backward pointer" },
    ],
    answer: "b",
  }),
  freezeItem({
    id: "linked_list-3",
    topic: "linked_list",
    prompt:
      "What does the next field of the last node of a singly linked list hold?",
    choices: [
      { id: "a", label: "The head node" },
      { id: "b", label: "Null (or an equivalent end marker)" },
      { id: "c", label: "The last node itself" },
      { id: "d", label: "The value 0" },
    ],
    answer: "b",
  }),

  // ----------------------------------------------------------- stack/queue
  freezeItem({
    id: "stack_queue-1",
    topic: "stack_queue",
    prompt:
      "Push 1, then 2, then 3 onto a stack. After one pop, which value is on top?",
    choices: [
      { id: "a", label: "1" },
      { id: "b", label: "2" },
      { id: "c", label: "3" },
      { id: "d", label: "The stack is empty" },
    ],
    answer: "b",
  }),
  freezeItem({
    id: "stack_queue-2",
    topic: "stack_queue",
    prompt:
      "Enqueue A, then B, then C into a queue. After one dequeue, which item is at the front?",
    choices: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
      { id: "c", label: "C" },
      { id: "d", label: "The queue is empty" },
    ],
    answer: "b",
  }),
  freezeItem({
    id: "stack_queue-3",
    topic: "stack_queue",
    prompt: "Which structure removes the most recently added item first?",
    choices: [
      { id: "a", label: "Queue" },
      { id: "b", label: "Stack" },
      { id: "c", label: "Linked list" },
      { id: "d", label: "Graph" },
    ],
    answer: "b",
  }),

  // ----------------------------------------------------------------- graph
  freezeItem({
    id: "graph-1",
    topic: "graph",
    prompt: "Breadth-first search from a start node visits nodes in what order?",
    choices: [
      { id: "a", label: "Increasing distance from the start" },
      { id: "b", label: "Decreasing distance from the start" },
      { id: "c", label: "A random order" },
      { id: "d", label: "Alphabetical order" },
    ],
    answer: "a",
  }),
  freezeItem({
    id: "graph-2",
    topic: "graph",
    prompt:
      "In breadth-first search, which structure holds discovered but not yet visited nodes?",
    choices: [
      { id: "a", label: "A stack" },
      { id: "b", label: "A queue" },
      { id: "c", label: "A hash set only" },
      { id: "d", label: "A binary tree" },
    ],
    answer: "b",
  }),
  freezeItem({
    id: "graph-3",
    topic: "graph",
    prompt:
      "Depth-first search is usually implemented with which structure for its frontier?",
    choices: [
      { id: "a", label: "A queue" },
      { id: "b", label: "A stack" },
      { id: "c", label: "A priority queue only" },
      { id: "d", label: "A linked list only" },
    ],
    answer: "b",
  }),
] satisfies readonly StudyItem[]);

const PHASE_ITEMS: Readonly<Record<StudyPhase, readonly string[]>> = Object.freeze({
  pre: ["arrays-1", "linked_list-1", "stack_queue-1", "graph-1"],
  post: ["arrays-2", "linked_list-2", "stack_queue-2", "graph-2"],
  delayed: ["arrays-3", "linked_list-3", "stack_queue-3", "graph-3"],
});

const BY_ID: ReadonlyMap<string, StudyItem> = new Map(
  ITEM_BANK.map((item) => [item.id, item]),
);

export function getItem(id: string): StudyItem | undefined {
  return BY_ID.get(id);
}

export function itemsForPhase(phase: StudyPhase): readonly StudyItem[] {
  const ids = PHASE_ITEMS[phase];
  const items: StudyItem[] = [];
  for (const id of ids) {
    const item = BY_ID.get(id);
    if (item === undefined) throw new Error(`Unknown study item ${id}`);
    items.push(item);
  }
  return Object.freeze(items);
}

/**
 * Exact multiple-choice grading. Missing answers count as incorrect; unknown
 * answer keys are ignored (only the phase's items are graded).
 */
export function gradeTest(
  phase: StudyPhase,
  answers: Readonly<Record<string, string>>,
): StudyTestResult {
  const items: TestItemResult[] = itemsForPhase(phase).map((item) => {
    const chosen = answers[item.id] ?? null;
    return Object.freeze({
      itemId: item.id,
      topic: item.topic,
      chosen,
      answer: item.answer,
      correct: chosen === item.answer,
    });
  });
  const correct = items.filter((item) => item.correct).length;
  return Object.freeze({
    phase,
    total: items.length,
    correct,
    score: items.length === 0 ? 0 : correct / items.length,
    items: Object.freeze(items),
  });
}

function toMs(value: string | number | Date): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  return new Date(value).getTime();
}

/** UTC ISO time at which the delayed test becomes available. */
export function delayedDueAt(
  assignedAt: string | number | Date,
  days: number = STUDY_DELAYED_DAYS,
): string {
  const ms = toMs(assignedAt);
  if (Number.isNaN(ms)) throw new RangeError("Invalid assignedAt time");
  if (!Number.isFinite(days) || days < 0) {
    throw new RangeError(`days must be non-negative, got ${String(days)}`);
  }
  return new Date(ms + days * MS_PER_DAY).toISOString();
}

export function isDelayedDue(
  dueAt: string | number | Date,
  now: string | number | Date = Date.now(),
): boolean {
  const due = toMs(dueAt);
  const current = toMs(now);
  if (Number.isNaN(due) || Number.isNaN(current)) return false;
  return current >= due;
}

/** Whole days remaining, rounded up; 0 when due or overdue. */
export function daysUntilDelayed(
  dueAt: string | number | Date,
  now: string | number | Date = Date.now(),
): number {
  const due = toMs(dueAt);
  const current = toMs(now);
  if (Number.isNaN(due) || Number.isNaN(current)) return 0;
  return Math.max(0, Math.ceil((due - current) / MS_PER_DAY));
}
