/**
 * Deterministic block randomization for the four-arm study.
 *
 * Every block of eight slots contains exactly two slots per arm. The order is
 * a Fisher-Yates shuffle seeded by `STUDY_SALT` + block index. The hash and PRNG
 * are pure TypeScript (no node:crypto, no Math.random) so the browser, tests and
 * a future server adapter derive the same arm from the same salt and slot.
 */

import {
  ARMS_PER_BLOCK,
  MS_PER_DAY,
  STUDY_ARMS,
  STUDY_BLOCK_SIZE,
  type StudyArm,
  type StudyAssignment,
} from "./types";

/** FNV-1a with a final avalanche; stable across platforms. */
export function hashSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d) >>> 0;
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** mulberry32 PRNG. Returns a float in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFor(salt: string, blockIndex: number): number {
  assertIndex(blockIndex, "blockIndex");
  return hashSeed(`${salt}:${String(blockIndex)}`);
}

function assertIndex(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer, got ${String(value)}`);
  }
}

/**
 * Immutable arm order for one block: two slots per arm, deterministically
 * shuffled. Same salt + block always returns the same order.
 */
export function blockArms(salt: string, blockIndex: number): readonly StudyArm[] {
  const arms: StudyArm[] = [];
  for (const arm of STUDY_ARMS) {
    for (let i = 0; i < ARMS_PER_BLOCK; i += 1) arms.push(arm);
  }

  const random = mulberry32(seedFor(salt, blockIndex));
  for (let i = arms.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = arms[i];
    const b = arms[j];
    if (a !== undefined && b !== undefined) {
      arms[i] = b;
      arms[j] = a;
    }
  }
  return Object.freeze(arms);
}

/** Arm for a zero-based enrollment slot. Same salt + slot => same arm. */
export function armForSlot(salt: string, slotIndex: number): StudyArm {
  assertIndex(slotIndex, "slotIndex");
  const blockIndex = Math.floor(slotIndex / STUDY_BLOCK_SIZE);
  const position = slotIndex % STUDY_BLOCK_SIZE;
  const arm = blockArms(salt, blockIndex)[position];
  if (arm === undefined) {
    throw new Error(`No arm for slot ${String(slotIndex)}`);
  }
  return arm;
}

export type AssignmentInput = {
  readonly studyId: string;
  readonly salt: string;
  readonly slotIndex: number;
  readonly assignedAt: string | number | Date;
  readonly delayedDays?: number;
};

function toIso(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid assignment time: ${String(value)}`);
  }
  return date.toISOString();
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

/**
 * Create a frozen arm assignment. The assignment itself carries every input
 * needed to reproduce it; later code treats it as read-only.
 */
export function createAssignment(input: AssignmentInput): StudyAssignment {
  if (input.studyId.trim().length === 0) {
    throw new Error("studyId must not be empty");
  }
  const delayedDays = input.delayedDays ?? 7;
  if (!Number.isFinite(delayedDays) || delayedDays < 0) {
    throw new RangeError(`delayedDays must be non-negative, got ${String(delayedDays)}`);
  }
  const assignedAt = toIso(input.assignedAt);
  const blockIndex = Math.floor(input.slotIndex / STUDY_BLOCK_SIZE);
  const delayedDueAt = new Date(
    new Date(assignedAt).getTime() + delayedDays * MS_PER_DAY,
  ).toISOString();

  return deepFreeze({
    studyId: input.studyId,
    arm: armForSlot(input.salt, input.slotIndex),
    blockIndex,
    slotIndex: input.slotIndex,
    assignedAt,
    delayedDueAt,
  });
}

export type ArmCounts = Readonly<Record<StudyArm, number>>;

export function armCounts(
  assignments: readonly Pick<StudyAssignment, "arm">[],
): ArmCounts {
  const counts: Record<StudyArm, number> = {
    text: 0,
    svg: 0,
    cinema_passive: 0,
    cinema_interactive: 0,
  };
  for (const assignment of assignments) counts[assignment.arm] += 1;
  return Object.freeze(counts);
}

/**
 * True when every complete block of eight has two slots per arm and any
 * trailing partial block has no arm more than twice. Used by the balance tests.
 */
export function isBalanced(
  assignments: readonly Pick<StudyAssignment, "arm">[],
): boolean {
  const total = assignments.length;
  if (total === 0) return true;
  const fullBlocks = Math.floor(total / STUDY_BLOCK_SIZE);
  for (let block = 0; block < fullBlocks; block += 1) {
    const slice = assignments.slice(
      block * STUDY_BLOCK_SIZE,
      (block + 1) * STUDY_BLOCK_SIZE,
    );
    const counts = armCounts(slice);
    for (const arm of STUDY_ARMS) {
      if (counts[arm] !== ARMS_PER_BLOCK) return false;
    }
  }
  const remainder = assignments.slice(fullBlocks * STUDY_BLOCK_SIZE);
  if (remainder.length === 0) return true;
  // Any prefix of a shuffled two-per-arm block contains at most two per arm.
  const counts = armCounts(remainder);
  return STUDY_ARMS.every((arm) => counts[arm] <= ARMS_PER_BLOCK);
}
