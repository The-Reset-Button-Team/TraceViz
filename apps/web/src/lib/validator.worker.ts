import type { AlgorithmId } from "@traceviz/algos";
import type { Trace } from "@traceviz/core";
import { runFromTrace, type RunTraceResult } from "./trace";

export interface ValidatorRequest {
  id: number;
  algorithmId: AlgorithmId;
  trace: Trace;
}

export interface ValidatorResponse {
  id: number;
  result: RunTraceResult;
}

interface WorkerScope {
  onmessage: ((event: MessageEvent<ValidatorRequest>) => void) | null;
  postMessage: (value: ValidatorResponse) => void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const { id, algorithmId, trace } = event.data;
  scope.postMessage({ id, result: runFromTrace(algorithmId, trace) });
};
