import { createHash } from "node:crypto";
import { count } from "drizzle-orm";
import type { AppDb } from "../db/client.js";
import { studyAssignments } from "../db/schema.js";

export const STUDY_ARMS = ["text", "passive", "predict_bughunt"] as const;
export type StudyArm = (typeof STUDY_ARMS)[number];

export const STUDY_BLOCK_SIZE = 6;
const ARMS_PER_BLOCK = 2;

function seedFrom(salt: string, blockIndex: number): number {
  const digest = createHash("sha256")
    .update(`${salt}:${String(blockIndex)}`)
    .digest();
  return digest.readUInt32BE(0);
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns the immutable arm order for one randomization block.
 * Every block contains exactly two slots per arm, shuffled deterministically
 * from STUDY_SALT so a released study can be reproduced.
 */
export function blockArms(salt: string, blockIndex: number): StudyArm[] {
  const arms: StudyArm[] = [];
  for (const arm of STUDY_ARMS) {
    for (let i = 0; i < ARMS_PER_BLOCK; i += 1) {
      arms.push(arm);
    }
  }

  const random = mulberry32(seedFrom(salt, blockIndex));
  for (let i = arms.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = arms[i];
    const b = arms[j];
    if (a !== undefined && b !== undefined) {
      arms[i] = b;
      arms[j] = a;
    }
  }
  return arms;
}

export function armForSlot(salt: string, slotIndex: number): StudyArm {
  const blockIndex = Math.floor(slotIndex / STUDY_BLOCK_SIZE);
  const position = slotIndex % STUDY_BLOCK_SIZE;
  const arm = blockArms(salt, blockIndex)[position];
  if (!arm) {
    throw new Error(`No arm for slot ${String(slotIndex)}`);
  }
  return arm;
}

export async function nextSlotIndex(db: AppDb): Promise<number> {
  const [row] = await db
    .select({ value: count(studyAssignments.userId) })
    .from(studyAssignments);
  return Number(row?.value ?? 0);
}
