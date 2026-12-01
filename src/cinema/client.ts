/**
 * Render-service client (P1).
 *
 * The service is optional: every call fails with a typed, offline-safe error
 * and the SVG workbench keeps working. Fetch, timing and polling are all
 * injectable so the contract is testable without a server.
 */

import { canonicalHashSync } from "../vta/canonical";
import type { CinemaExportRequest } from "./export";
import { totalDurationMs } from "./segments";
import type {
  CinemaJob,
  CinemaJobStatus,
  CinemaManifest,
  CinemaScript,
  CinemaSegment,
} from "./types";

export type CinemaFetchInit = {
  readonly method?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
  readonly signal?: unknown;
};

export type CinemaFetchResponse = {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
};

export type CinemaFetch = (
  url: string,
  init?: CinemaFetchInit,
) => Promise<CinemaFetchResponse>;

export type CinemaClientErrorCode =
  | "offline"
  | "timeout"
  | "http"
  | "invalid"
  | "job_failed"
  | "job_cancelled";

export class CinemaClientError extends Error {
  readonly code: CinemaClientErrorCode;
  readonly status?: number;

  constructor(code: CinemaClientErrorCode, message: string, status?: number) {
    super(message);
    this.name = "CinemaClientError";
    this.code = code;
    if (status !== undefined) {
      this.status = status;
    }
  }
}

export type CinemaHealthResult =
  | {
      readonly ok: true;
      readonly ms: number;
      readonly info: Readonly<Record<string, unknown>>;
    }
  | {
      readonly ok: false;
      readonly ms: number;
      readonly error: CinemaClientError;
    };

export type CinemaSegmentRequestResult = {
  readonly key: string;
  readonly cached: boolean;
  readonly job?: CinemaJob;
};

export type CinemaClientOptions = {
  readonly baseUrl: string;
  readonly fetch?: CinemaFetch;
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
  readonly maxPolls?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
};

export type CinemaClient = {
  readonly baseUrl: string;
  health(): Promise<CinemaHealthResult>;
  requestSegment(key: string, script: unknown): Promise<CinemaSegmentRequestResult>;
  pollJob(jobId: string): Promise<CinemaJob>;
  requestExport(request: CinemaExportRequest): Promise<{ readonly jobId: string }>;
  manifest(
    script: CinemaScript,
    segments: readonly CinemaSegment[],
    options?: CinemaManifestOptions,
  ): CinemaManifest;
};

export type CinemaManifestOptions = {
  readonly cachedKeys?: ReadonlySet<string>;
};

const JOB_STATUSES: readonly CinemaJobStatus[] = [
  "queued",
  "rendering",
  "ready",
  "failed",
  "cancelled",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function toClientError(error: unknown): CinemaClientError {
  if (error instanceof CinemaClientError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  return new CinemaClientError("offline", message);
}

function defaultNow(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function defaultFetch(): CinemaFetch {
  return async (url, init) => {
    const globalFetch = (globalThis as { fetch?: typeof fetch }).fetch;
    if (globalFetch === undefined) {
      throw new CinemaClientError("offline", "fetch is not available");
    }
    const response = await globalFetch(url, init as RequestInit);
    return response as CinemaFetchResponse;
  };
}

function trimBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/u, "");
}

async function withTimeout<T>(
  factory: (signal: AbortSignal | undefined) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  if (timeoutMs <= 0) {
    return factory(undefined);
  }
  const controller =
    typeof AbortController === "undefined" ? undefined : new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller?.abort();
      reject(
        new CinemaClientError(
          "timeout",
          `request timed out after ${String(timeoutMs)} ms`,
        ),
      );
    }, timeoutMs);
  });
  try {
    return await Promise.race([factory(controller?.signal), timeout]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function readJobId(body: unknown): string {
  if (!isRecord(body)) {
    throw new CinemaClientError("invalid", "response did not contain a job id");
  }
  const value = body["jobId"] ?? body["job_id"] ?? body["id"];
  if (typeof value !== "string" || value.length === 0) {
    throw new CinemaClientError("invalid", "response did not contain a job id");
  }
  return value;
}

function parseJob(body: unknown, fallbackId: string): CinemaJob {
  if (!isRecord(body)) {
    throw new CinemaClientError("invalid", "job response was not an object");
  }
  const statusValue = body["status"];
  const status = JOB_STATUSES.find((candidate) => candidate === statusValue);
  if (status === undefined) {
    throw new CinemaClientError("invalid", "job response had no valid status");
  }
  const rawProgress = body["progress"];
  const progress =
    typeof rawProgress === "number" && Number.isFinite(rawProgress)
      ? rawProgress
      : 0;
  const id = typeof body["id"] === "string" ? body["id"] : fallbackId;
  const key = typeof body["key"] === "string" ? body["key"] : undefined;
  const error = typeof body["error"] === "string" ? body["error"] : undefined;
  const url = typeof body["url"] === "string" ? body["url"] : undefined;

  return {
    id,
    status,
    progress,
    ...(key === undefined ? {} : { key }),
    ...(error === undefined ? {} : { error }),
    ...(url === undefined ? {} : { url }),
  };
}

/** Build an immutable manifest ref for each planned segment. */
export function buildManifest(
  script: CinemaScript,
  segments: readonly CinemaSegment[],
  baseUrl: string,
  options: CinemaManifestOptions = {},
): CinemaManifest {
  const base = trimBaseUrl(baseUrl);
  const cachedKeys = options.cachedKeys;

  const refs = segments.map((segment) => ({
    key: segment.key,
    startSeq: segment.startSeq,
    endSeq: segment.endSeq,
    startMs: segment.startMs,
    durationMs: segment.durationMs,
    url: `${base}/v1/segments/${segment.key}.mp4`,
    posterUrl: `${base}/v1/segments/${segment.key}.jpg`,
    cached: cachedKeys?.has(segment.key) ?? false,
    // Transition frames map a seq to its start time. The source frame is an
    // exact copy of the previous segment's last transition, so only the first
    // segment publishes seq 0; every seq then has exactly one global time.
    eventTimesMs: segment.frames
      .filter(
        (frame) => frame.seq !== segment.startSeq || segment.startSeq === 0,
      )
      .map((frame) => ({
        seq: frame.seq,
        ms: frame.startMs,
      })),
  }));

  return {
    schemaVersion: script.schemaVersion,
    scriptHash: canonicalHashSync(script),
    canvas: script.canvas,
    theme: script.theme,
    provenance: script.provenance,
    segments: refs,
    durationMs: totalDurationMs(segments),
    ...(script.fork === undefined ? {} : { fork: script.fork }),
    ...(script.divergence === undefined ? {} : { divergence: script.divergence }),
  };
}

export function createCinemaClient(options: CinemaClientOptions): CinemaClient {
  const baseUrl = trimBaseUrl(options.baseUrl);
  const fetchImpl = options.fetch ?? defaultFetch();
  const timeoutMs = Math.max(0, options.timeoutMs ?? 5_000);
  const pollIntervalMs = Math.max(0, options.pollIntervalMs ?? 250);
  const maxPolls = Math.max(0, Math.floor(options.maxPolls ?? 120));
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? defaultNow;

  async function requestJson(
    url: string,
    init: CinemaFetchInit,
  ): Promise<{ readonly status: number; readonly body: unknown }> {
    let response: CinemaFetchResponse;
    try {
      response = await withTimeout(
        (signal) =>
          fetchImpl(url, signal === undefined ? init : { ...init, signal }),
        timeoutMs,
      );
    } catch (error) {
      throw toClientError(error);
    }

    if (response.status < 200 || response.status >= 300) {
      throw new CinemaClientError(
        "http",
        `request to ${url} returned ${String(response.status)}`,
        response.status,
      );
    }

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { status: response.status, body };
  }

  async function pollJob(jobId: string): Promise<CinemaJob> {
    const url = `${baseUrl}/v1/jobs/${encodeURIComponent(jobId)}`;
    for (let attempt = 0; attempt <= maxPolls; attempt += 1) {
      if (attempt > 0) {
        await sleep(pollIntervalMs);
      }
      const { body } = await requestJson(url, { method: "GET" });
      const job = parseJob(body, jobId);
      if (
        job.status === "ready" ||
        job.status === "failed" ||
        job.status === "cancelled"
      ) {
        return job;
      }
    }
    throw new CinemaClientError(
      "timeout",
      `job ${jobId} did not finish after ${String(maxPolls)} polls`,
    );
  }

  return {
    baseUrl,
    async health(): Promise<CinemaHealthResult> {
      const started = now();
      try {
        const { body } = await requestJson(`${baseUrl}/healthz`, {
          method: "GET",
        });
        return {
          ok: true,
          ms: now() - started,
          info: isRecord(body) ? body : {},
        };
      } catch (error) {
        return {
          ok: false,
          ms: now() - started,
          error: toClientError(error),
        };
      }
    },
    async requestSegment(
      key: string,
      script: unknown,
    ): Promise<CinemaSegmentRequestResult> {
      const { status, body } = await requestJson(`${baseUrl}/v1/segments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, script }),
      });

      if (status === 200) {
        return { key, cached: true };
      }
      if (status === 202) {
        const job = await pollJob(readJobId(body));
        if (job.status === "failed") {
          throw new CinemaClientError(
            "job_failed",
            job.error ?? `render job ${job.id} failed`,
          );
        }
        if (job.status === "cancelled") {
          throw new CinemaClientError(
            "job_cancelled",
            `render job ${job.id} was cancelled`,
          );
        }
        return { key, cached: false, job };
      }
      throw new CinemaClientError(
        "http",
        `segment request returned ${String(status)}`,
        status,
      );
    },
    pollJob,
    async requestExport(
      request: CinemaExportRequest,
    ): Promise<{ readonly jobId: string }> {
      const { body } = await requestJson(`${baseUrl}/v1/exports`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      });
      return { jobId: readJobId(body) };
    },
    manifest(
      script: CinemaScript,
      segments: readonly CinemaSegment[],
      manifestOptions: CinemaManifestOptions = {},
    ): CinemaManifest {
      return buildManifest(script, segments, baseUrl, manifestOptions);
    },
  };
}

/** True when an error means the render service could not be reached. */
export function isOfflineError(error: unknown): boolean {
  return error instanceof CinemaClientError && error.code === "offline";
}
