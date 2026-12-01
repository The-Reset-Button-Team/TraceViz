/**
 * Fork contract (agent item 7, spec section 6). Phase 2: written as todos until
 * src/fork exists; the tree, checkpoints and diff are fork-engineer's lane.
 */
import { describe, it } from "vitest";

describe("fork engine (Phase 2)", () => {
  it.todo(
    "a data fork at step k equals a fresh run with the edited input",
  );
  it.todo(
    "a decision override changes only events at or after the overridden builtin call",
  );
  it.todo("forking never mutates the parent run or its events");
  it.todo("a code fork restarts at step 0 and keeps the baseline lane");
  it.todo(
    "firstDivergence returns the first differing event type or payload, and null for identical runs",
  );
  it.todo("the tree prunes the oldest non-pinned branch beyond four live branches");
  it.todo(
    "checkRun on learner code returns passes(50) or the first shrunk failing input",
  );
  it.todo("failure explanations use templates only and name the failing step");
});
