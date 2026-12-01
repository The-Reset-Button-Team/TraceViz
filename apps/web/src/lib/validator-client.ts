import type { AlgorithmId } from "@traceviz/algos";
import type { Trace } from "@traceviz/core";
import type { RunTraceResult } from "./trace";

interface ValidatorResponse {
  id: number;
  result: RunTraceResult;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (result: RunTraceResult) => void>();

function getWorker(): Worker | null {
  if (typeof Worker === "undefined") {
    return null;
  }
  if (worker === null) {
    try {
      worker = new Worker(new URL("./validator.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = (event: MessageEvent<ValidatorResponse>) => {
        const resolve = pending.get(event.data.id);
        if (resolve) {
          pending.delete(event.data.id);
          resolve(event.data.result);
        }
      };
      worker.onerror = () => {
        for (const resolve of pending.values()) {
          resolve({
            ok: false,
            error: "Trace validation worker failed",
          });
        }
        pending.clear();
        worker = null;
      };
    } catch {
      worker = null;
    }
  }
  return worker;
}

/**
 * Validates a trace off the main thread. Returns null when workers are not
 * available so callers can fall back to synchronous validation.
 */
export function validateInWorker(
  algorithmId: AlgorithmId,
  trace: Trace,
): Promise<RunTraceResult> | null {
  const instance = getWorker();
  if (instance === null) {
    return null;
  }
  const id = nextId;
  nextId += 1;
  return new Promise<RunTraceResult>((resolve) => {
    pending.set(id, resolve);
    instance.postMessage({ id, algorithmId, trace });
  });
}
