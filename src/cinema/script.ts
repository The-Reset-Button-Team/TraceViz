/**
 * CinemaScript builder (P1).
 *
 * Turns a validated replay `Run` into data-only render frames. Every frame is
 * derived from `stateAt` + the render layer's own scene adapter and recipe
 * table, so the video can never disagree with the SVG workbench. Nothing here
 * renders, schedules or touches the DOM.
 */

import { narrate } from "../narration/narrate";
import type { ProgramNotes } from "../narration/notes";
import { recipeFor, RECIPES } from "../render/recipes";
import type { Recipe } from "../render/recipes";
import { diffScenes } from "../render/scene-diff";
import type { SceneEntity } from "../render/scene-diff";
import { sceneFromState } from "../render/templates/scene";
import type { SceneView } from "../render/templates/types";
import { canonicalHashSync } from "../vta/canonical";
import { stateAt } from "../vta/snapshot";
import type { TraceEvent } from "../vta/types";
import {
  CINEMA_CANVAS_HEIGHT,
  CINEMA_CANVAS_WIDTH,
  CINEMA_FPS,
  CINEMA_LAYOUT_VERSION,
  CINEMA_RENDERER_VERSION,
  CINEMA_SCHEMA_VERSION,
} from "./types";
import type {
  CinemaCanvas,
  CinemaEvent,
  CinemaFrame,
  CinemaProvenance,
  CinemaScript,
  CinemaSessionInput,
} from "./types";

/** Hash of the recipe table: the same table SVG animates with. */
export const CINEMA_RECIPES_HASH = canonicalHashSync(RECIPES);

/** The recipe used for the initial state, which has no event. */
const STILL_RECIPE: Pick<Recipe, "kind" | "durationMs" | "easing"> = {
  kind: "none",
  durationMs: 0,
  easing: "linear",
};

export type CinemaScriptOptions = {
  /** Per-program-line narration notes (docs/vta-spec.md section 11). */
  readonly notes?: ProgramNotes;
  /** Canvas override; the default is the fixed 16:9 Cinema canvas. */
  readonly canvas?: Pick<CinemaCanvas, "width" | "height">;
  /** Overrides exist for golden tests, not for production variation. */
  readonly rendererVersion?: string;
  readonly layoutVersion?: string;
};

/**
 * Entities the scene adapter can visually change. `diffScenes` expects a flat
 * list with stable ids; this is the only place a SceneView is flattened.
 */
function sceneEntities(scene: SceneView): readonly SceneEntity[] {
  switch (scene.kind) {
    case "ArrayRow":
      return [
        ...scene.items.map((item) => ({
          id: `item:${item.index}`,
          index: item.index,
          value: item.value,
          state: item.state,
        })),
        ...scene.pointers.map((pointer) => ({
          id: pointer.id,
          label: pointer.label,
          index: pointer.index,
          state: pointer.state,
        })),
      ];
    case "LinkedList":
      return scene.nodes.map((node) => ({
        id: `node:${node.id}`,
        value: node.value,
        next: node.next,
        unreachable: node.unreachable,
        state: node.state,
      }));
    case "StackQueue":
      return scene.items.map((item) => ({
        id: `item:${item.id}`,
        value: item.value,
        state: item.state,
      }));
    case "Graph":
      return [
        ...scene.nodes.map((node) => ({
          id: `node:${node.id}`,
          label: node.label,
          state: node.state,
        })),
        ...scene.edges.map((edge) => ({
          id: `edge:${edge.from}->${edge.to}`,
          from: edge.from,
          to: edge.to,
          state: edge.state,
        })),
      ];
    case "Scheduler":
      return [
        ...scene.processes.map((process) => ({
          id: `process:${process.id}`,
          remaining: process.remaining,
          phase: process.phase,
          state: process.state,
        })),
        ...scene.gantt.map((bar) => ({
          id: bar.id,
          pid: bar.pid,
          start: bar.start,
          end: bar.end,
          state: bar.state,
        })),
      ];
    case "Paging":
      return [
        ...scene.frames.map((frame) => ({
          id: `frame:${frame.index}`,
          page: frame.page,
          state: frame.state,
        })),
        ...scene.references.map((page, index) => ({
          id: `ref:${index}`,
          page,
          state: index === scene.cursor - 1 ? "active" : "idle",
        })),
      ];
    case "BTree":
      return [
        ...scene.nodes.map((node) => ({
          id: `node:${node.id}`,
          keys: node.keys,
          leaf: node.leaf,
          state: node.state,
        })),
        ...scene.edges.map((edge) => ({
          id: `edge:${edge.from}->${edge.to}`,
          from: edge.from,
          to: edge.to,
          state: edge.state,
        })),
      ];
    case "Transactions":
      return [
        ...scene.variables.map((variable) => ({
          id: `var:${variable.index}`,
          value: variable.value,
          lockedBy: variable.lockedBy,
        })),
        ...scene.transactions.map((txn) => ({
          id: `txn:${txn.id}`,
          status: txn.status,
          reads: txn.reads,
          writes: txn.writes,
        })),
        ...scene.schedule.map((op, index) => ({
          id: `schedule:${index}`,
          txn: op.txn,
          op: op.op,
          variable: op.variable,
          value: op.value,
        })),
      ];
  }
}

/** Entities added or changed in the next scene, in next-scene order. */
function changedIdsFor(
  previous: readonly SceneEntity[],
  next: readonly SceneEntity[],
): readonly string[] {
  if (previous.length === 0 && next.length === 0) {
    return [];
  }
  return diffScenes(previous, next).onlyChanged.map((entity) => entity.id);
}

function frameRecipe(event: TraceEvent | null): Pick<Recipe, "kind" | "durationMs" | "easing"> {
  if (event === null) {
    return STILL_RECIPE;
  }
  const recipe = recipeFor(event.type);
  return {
    kind: recipe.kind,
    durationMs: recipe.durationMs,
    easing: recipe.easing,
  };
}

/** Only type + payload travel to the renderer; ids stay TraceScript-local. */
function cinemaEvent(event: TraceEvent | null): CinemaEvent | null {
  if (event === null) {
    return null;
  }
  return { type: event.type, payload: event.payload };
}

function provenanceFor(input: CinemaSessionInput): CinemaProvenance {
  return {
    runId: input.run.id,
    packId: input.packId,
    template: input.template,
    label: input.label,
    validationOk: input.validationOk,
    authoritative: "svg",
    ...(input.programId === undefined ? {} : { programId: input.programId }),
    ...(input.validationHash === undefined
      ? {}
      : { validationHash: input.validationHash }),
  };
}

/**
 * Build the full script. Frame `seq` carries the state after `seq` events and
 * the event that produced it (`events[seq - 1]`); frame 0 is the initial
 * state. `startMs` is the absolute start of that frame's transition, and the
 * frame's `durationMs` is the recipe duration of its event.
 */
export function buildCinemaScript(
  input: CinemaSessionInput,
  options: CinemaScriptOptions = {},
): CinemaScript {
  const { run, template } = input;
  const notes = options.notes ?? {};
  const width = options.canvas?.width ?? CINEMA_CANVAS_WIDTH;
  const height = options.canvas?.height ?? CINEMA_CANVAS_HEIGHT;

  const frames: CinemaFrame[] = [];
  let previous: readonly SceneEntity[] = [];
  let startMs = 0;

  for (let seq = 0; seq <= run.events.length; seq += 1) {
    const state = stateAt(run, seq);
    const event = seq === 0 ? null : (run.events[seq - 1] ?? null);
    const scene = sceneFromState(template, state, event ?? undefined);
    const entities = sceneEntities(scene);
    const durationMs = event === null ? 0 : recipeFor(event.type).durationMs;

    frames.push({
      seq,
      startMs,
      durationMs,
      scene,
      event: cinemaEvent(event),
      recipe: frameRecipe(event),
      narration: event === null ? "" : narrate(event, notes),
      changedIds: changedIdsFor(previous, entities),
      stateHash: canonicalHashSync(state),
    });

    previous = entities;
    startMs += durationMs;
  }

  return {
    schemaVersion: CINEMA_SCHEMA_VERSION,
    rendererVersion: options.rendererVersion ?? CINEMA_RENDERER_VERSION,
    layoutVersion: options.layoutVersion ?? CINEMA_LAYOUT_VERSION,
    recipesHash: CINEMA_RECIPES_HASH,
    theme: input.theme,
    canvas: { width, height, fps: CINEMA_FPS },
    provenance: provenanceFor(input),
    frames,
    ...(input.fork === undefined ? {} : { fork: input.fork }),
    ...(input.divergence === undefined ? {} : { divergence: input.divergence }),
  };
}

/** Timeline length of a script, derived from its frames. */
export function scriptDurationMs(script: CinemaScript): number {
  const last = script.frames[script.frames.length - 1];
  if (last === undefined) {
    return 0;
  }
  return last.startMs + last.durationMs;
}
