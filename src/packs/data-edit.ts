/**
 * Small adapters that let the fork UI edit a pack-specific value without
 * pretending every subject has an array. They only reshape the input; the pack
 * schema and reducer remain the truth.
 */

import type { Input } from "../vta/types";
import type { DataEditSpec } from "./types";

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function numberList(value: unknown): number[] {
  return Array.isArray(value) ? value.filter(isNumber) : [];
}

function listField(
  input: Input,
  keys: readonly string[],
): { key: string; values: number[] } | null {
  for (const key of keys) {
    const raw = input[key];
    if (Array.isArray(raw) && raw.every(isNumber)) {
      return { key, values: raw as number[] };
    }
  }
  return null;
}

/** A numeric list under the first matching key. `apply` preserves that key. */
export function listDataEdit(
  keys: readonly string[],
  labels?: (input: Input, index: number) => string,
): DataEditSpec {
  return {
    values(input) {
      return listField(input, keys)?.values ?? [];
    },
    ...(labels === undefined
      ? {}
      : {
          labels(input: Input): readonly string[] {
            return (listField(input, keys)?.values ?? []).map((_value, index) =>
              labels(input, index),
            );
          },
        }),
    apply(input, index, value) {
      const field = listField(input, keys);
      if (field === null || index < 0 || index >= field.values.length) {
        throw new Error(`data edit index ${String(index)} is outside ${field?.key ?? keys[0] ?? "the list"}`);
      }
      const next = [...field.values];
      next[index] = value;
      return { ...input, [field.key]: next };
    },
  };
}

export function arrayDataEdit(): DataEditSpec {
  return listDataEdit(["arr", "array"], (_input, index) => `index ${String(index)}`);
}

export function linkedListDataEdit(): DataEditSpec {
  return listDataEdit(["values"], (_input, index) => `node ${String(index)} value`);
}

export function stackQueueDataEdit(): DataEditSpec {
  return listDataEdit(["arr", "values"], (_input, index) => `item ${String(index)}`);
}

export function pageReferenceDataEdit(): DataEditSpec {
  return listDataEdit(
    ["references"],
    (_input, index) => `reference ${String(index)} page`,
  );
}

export function btreeKeyDataEdit(): DataEditSpec {
  return listDataEdit(["keys"], (_input, index) => `key ${String(index)}`);
}

export function schedulingDataEdit(): DataEditSpec {
  return {
    values(input) {
      const processes = Array.isArray(input["processes"]) ? input["processes"] : [];
      const bursts = processes.flatMap((entry) => {
        if (entry === null || typeof entry !== "object") {
          return [];
        }
        const burst = (entry as Record<string, unknown>)["burst"];
        return isNumber(burst) ? [burst] : [];
      });
      const quantum = input["quantum"];
      return isNumber(quantum) ? [...bursts, quantum] : bursts;
    },
    labels(input) {
      const processes = Array.isArray(input["processes"]) ? input["processes"] : [];
      const labels = processes.flatMap((entry) => {
        if (entry === null || typeof entry !== "object") {
          return [];
        }
        const id = (entry as Record<string, unknown>)["id"];
        return [typeof id === "number" ? `P${String(id)} burst` : "process burst"];
      });
      return isNumber(input["quantum"]) ? [...labels, "quantum"] : labels;
    },
    apply(input, index, value) {
      const processes = Array.isArray(input["processes"])
        ? input["processes"]
        : [];
      if (index === processes.length) {
        return { ...input, quantum: value };
      }
      return {
        ...input,
        processes: processes.map((entry, position) => {
          if (position !== index || entry === null || typeof entry !== "object") {
            return entry;
          }
          return { ...(entry as Record<string, unknown>), burst: value };
        }),
      };
    },
  };
}

export function graphDataEdit(): DataEditSpec {
  return {
    values(input) {
      const nodes = Array.isArray(input["nodes"]) ? input["nodes"] : [];
      const start = typeof input["start"] === "string" ? input["start"] : "";
      const index = nodes.findIndex((node) => node === start);
      return [index < 0 ? 0 : index];
    },
    labels() {
      return ["start node index"];
    },
    apply(input, _index, value) {
      const nodes = Array.isArray(input["nodes"]) ? input["nodes"] : [];
      if (nodes.length === 0) {
        return input;
      }
      const position =
        ((Math.trunc(value) % nodes.length) + nodes.length) % nodes.length;
      return { ...input, start: nodes[position] };
    },
  };
}

export function concurrencyDataEdit(): DataEditSpec {
  return {
    values(input) {
      const x = input["x"];
      const y = input["y"];
      return [isNumber(x) ? x : 0, isNumber(y) ? y : 0];
    },
    labels() {
      return ["x initial value", "y initial value"];
    },
    apply(input, index, value) {
      return index === 0 ? { ...input, x: value } : { ...input, y: value };
    },
  };
}

export { numberList };
