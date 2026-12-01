import { describe, expect, it } from "vitest";
import {
  armCounts,
  armForSlot,
  blockArms,
  createAssignment,
  isBalanced,
  seedFor,
} from "./assign";
import { ARMS_PER_BLOCK, STUDY_ARMS, STUDY_BLOCK_SIZE } from "./types";

const SALT = "study-salt-alpha";
const ASSIGNED_AT = "2026-12-01T09:00:00.000Z";

describe("block randomization", () => {
  it("gives every block exactly two slots per arm", () => {
    for (let block = 0; block < 25; block += 1) {
      const arms = blockArms(SALT, block);
      expect(arms).toHaveLength(STUDY_BLOCK_SIZE);
      const counts = armCounts(arms.map((arm) => ({ arm })));
      for (const arm of STUDY_ARMS) {
        expect(counts[arm]).toBe(ARMS_PER_BLOCK);
      }
    }
  });

  it("is deterministic for the same salt and block", () => {
    for (let block = 0; block < 10; block += 1) {
      expect(blockArms(SALT, block)).toEqual(blockArms(SALT, block));
      expect(seedFor(SALT, block)).toBe(seedFor(SALT, block));
    }
  });

  it("maps the same salt and slot to the same arm", () => {
    for (let slot = 0; slot < 200; slot += 1) {
      expect(armForSlot(SALT, slot)).toBe(armForSlot(SALT, slot));
    }
  });

  it("is balanced across a whole number of blocks", () => {
    const arms = Array.from({ length: 800 }, (_, slot) => ({
      arm: armForSlot(SALT, slot),
    }));
    expect(isBalanced(arms)).toBe(true);
    const counts = armCounts(arms);
    for (const arm of STUDY_ARMS) expect(counts[arm]).toBe(200);
  });

  it("keeps any prefix within two slots per arm", () => {
    for (let size = 0; size <= STUDY_BLOCK_SIZE * 2; size += 1) {
      const prefix = Array.from({ length: size }, (_, slot) => ({
        arm: armForSlot(SALT, slot),
      }));
      expect(isBalanced(prefix)).toBe(true);
    }
  });

  it("derives a different order when the salt changes", () => {
    const changed = Array.from({ length: 20 }, (_, block) =>
      blockArms(SALT, block).join(",") !== blockArms("other-salt", block).join(","),
    );
    expect(changed.some(Boolean)).toBe(true);
  });

  it("rejects negative or fractional slots", () => {
    expect(() => armForSlot(SALT, -1)).toThrow(RangeError);
    expect(() => armForSlot(SALT, 1.5)).toThrow(RangeError);
  });
});

describe("assignment", () => {
  it("is immutable and records how it was derived", () => {
    const assignment = createAssignment({
      studyId: "study_abc",
      salt: SALT,
      slotIndex: 9,
      assignedAt: ASSIGNED_AT,
    });
    expect(Object.isFrozen(assignment)).toBe(true);
    expect(assignment.blockIndex).toBe(1);
    expect(assignment.slotIndex).toBe(9);
    expect(assignment.arm).toBe(armForSlot(SALT, 9));
    expect(() => {
      (assignment as { arm: string }).arm = "text";
    }).toThrow(TypeError);
  });

  it("sets the delayed test due date from the configured days", () => {
    const assignment = createAssignment({
      studyId: "study_abc",
      salt: SALT,
      slotIndex: 0,
      assignedAt: ASSIGNED_AT,
      delayedDays: 7,
    });
    const expected = new Date(
      new Date(ASSIGNED_AT).getTime() + 7 * 24 * 60 * 60 * 1000,
    ).toISOString();
    expect(assignment.delayedDueAt).toBe(expected);
  });
});
