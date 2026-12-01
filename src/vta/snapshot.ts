/**
 * Phase 0 stub. vta-core owns this file in Phase 1 and replaces it with
 * checkpointed replay (every K events).
 */
import type { Run, State } from "./types";

export function stateAt(run: Run, seq: number): State {
  if (seq <= 0) {
    return run.initial_state;
  }
  return run.final_state;
}
