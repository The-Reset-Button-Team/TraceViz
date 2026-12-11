import type { State } from "../vta/types";
import type { EntityId } from "./primitives/types";
import { deepEqual } from "./stable";

/**
 * Scene diffing. Given state N and state N+1, report only the entities whose
 * presentation changed so the renderer can skip untouched work.
 */

export type SceneEntity = {
  readonly id: EntityId;
} & Readonly<Record<string, unknown>>;

export type Scene = readonly SceneEntity[];

export type SceneDiff = {
  readonly changed: readonly EntityId[];
  readonly added: readonly EntityId[];
  readonly removed: readonly EntityId[];
  readonly unchanged: readonly EntityId[];
  /** Next-state entities that were added or changed, in next-state order. */
  readonly onlyChanged: Scene;
};

function indexById(scene: Scene): Map<EntityId, SceneEntity> {
  const map = new Map<EntityId, SceneEntity>();
  for (const entity of scene) {
    map.set(entity.id, entity);
  }
  return map;
}

export function diffScenes(prev: Scene, next: Scene): SceneDiff {
  const before = indexById(prev);
  const after = indexById(next);
  const changed: EntityId[] = [];
  const added: EntityId[] = [];
  const unchanged: EntityId[] = [];
  const onlyChanged: SceneEntity[] = [];

  for (const entity of next) {
    const previous = before.get(entity.id);
    if (previous === undefined) {
      added.push(entity.id);
      onlyChanged.push(entity);
      continue;
    }
    if (deepEqual(previous, entity)) {
      unchanged.push(entity.id);
    } else {
      changed.push(entity.id);
      onlyChanged.push(entity);
    }
  }

  const removed: EntityId[] = [];
  for (const entity of prev) {
    if (!after.has(entity.id)) {
      removed.push(entity.id);
    }
  }

  return { changed, added, removed, unchanged, onlyChanged };
}

export type StateDiff = {
  readonly changedKeys: readonly string[];
  readonly addedKeys: readonly string[];
  readonly removedKeys: readonly string[];
};

/** Key-level diff for generic replay states. */
export function diffStates(prev: State, next: State): StateDiff {
  const changedKeys: string[] = [];
  const addedKeys: string[] = [];
  const removedKeys: string[] = [];

  for (const key of Object.keys(next)) {
    if (!(key in prev)) {
      addedKeys.push(key);
    } else if (!deepEqual(prev[key], next[key])) {
      changedKeys.push(key);
    }
  }
  for (const key of Object.keys(prev)) {
    if (!(key in next)) {
      removedKeys.push(key);
    }
  }

  return { changedKeys, addedKeys, removedKeys };
}
