import { describe, expect, it } from "vitest";
import { buildExportRequest } from "./export";
import type { CinemaFetch, CinemaFetchInit, CinemaFetchResponse } from "./client";
import {
  buildManifest,
  createCinemaClient,
  isOfflineError,
} from "./client";
import { makeInput, makeRun } from "./fixtures";
import { buildCinemaScript } from "./script";
import { planSegments } from "./segments";

function response(status: number, body: unknown): CinemaFetchResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

type Call = { readonly url: string; readonly init?: CinemaFetchInit };

function recordingFetch(
  handler: (
    url: string,
    init?: CinemaFetchInit,
  ) => CinemaFetchResponse | Promise<CinemaFetchResponse>,
): { readonly fetch: CinemaFetch; readonly calls: Call[] } {
  const calls: Call[] = [];
  const fetchImpl: CinemaFetch = async (url, init) => {
    calls.push(init === undefined ? { url } : { url, init });
    return handler(url, init);
  };
  return { fetch: fetchImpl, calls };
}

function cinemaFixtures() {
  const run = makeRun({ compareCount: 12 });
  const script = buildCinemaScript(makeInput(run));
  const segments = planSegments(script);
  return { script, segments };
}

describe("createCinemaClient health", () => {
  it("reports versions on success", async () => {
    const { fetch } = recordingFetch(() =>
      response(200, { manim: "0.18", gpu: false }),
    );
    const client = createCinemaClient({
      baseUrl: "http://render.test/",
      fetch,
      now: () => 10,
    });
    const health = await client.health();
    expect(health).toMatchObject({ ok: true, ms: 0 });
    if (health.ok) {
      expect(health.info).toEqual({ manim: "0.18", gpu: false });
    }
  });

  it("is offline-safe when fetch throws", async () => {
    const { fetch } = recordingFetch(async () => {
      throw new Error("network down");
    });
    const client = createCinemaClient({ baseUrl: "http://render.test", fetch });
    const health = await client.health();
    expect(health.ok).toBe(false);
    if (!health.ok) {
      expect(health.error.code).toBe("offline");
    }
  });

  it("times out a hung request", async () => {
    const { fetch } = recordingFetch(
      () => new Promise<CinemaFetchResponse>(() => undefined),
    );
    const client = createCinemaClient({
      baseUrl: "http://render.test",
      fetch,
      timeoutMs: 5,
    });
    await expect(client.requestSegment("key", {})).rejects.toMatchObject({
      code: "timeout",
    });
  });
});

describe("createCinemaClient segments", () => {
  it("returns a cache hit from a 200 response", async () => {
    const { fetch, calls } = recordingFetch(() =>
      response(200, { url: "http://render.test/v1/segments/abc.mp4" }),
    );
    const client = createCinemaClient({
      baseUrl: "http://render.test",
      fetch,
    });

    const result = await client.requestSegment("abc", { frames: [] });
    expect(result).toEqual({ key: "abc", cached: true });
    expect(calls[0]?.url).toBe("http://render.test/v1/segments");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(calls[0]?.init?.body).toContain("\"key\":\"abc\"");
  });

  it("polls a 202 job until it is ready", async () => {
    const { fetch, calls } = recordingFetch((url) => {
      if (url.endsWith("/v1/segments")) {
        return response(202, { jobId: "job-1" });
      }
      return response(200, {
        id: "job-1",
        status: "ready",
        progress: 1,
        url: "http://render.test/v1/segments/abc.mp4",
      });
    });
    const client = createCinemaClient({
      baseUrl: "http://render.test",
      fetch,
      pollIntervalMs: 0,
      sleep: async () => undefined,
    });

    const result = await client.requestSegment("abc", { frames: [] });
    expect(result.cached).toBe(false);
    expect(result.job?.status).toBe("ready");
    expect(calls.map((call) => call.url)).toEqual([
      "http://render.test/v1/segments",
      "http://render.test/v1/jobs/job-1",
    ]);
  });

  it("surfaces a failed job", async () => {
    const { fetch } = recordingFetch((url) => {
      if (url.endsWith("/v1/segments")) {
        return response(202, { jobId: "job-2" });
      }
      return response(200, { status: "failed", error: "encoder crashed" });
    });
    const client = createCinemaClient({
      baseUrl: "http://render.test",
      fetch,
      sleep: async () => undefined,
    });
    await expect(client.requestSegment("abc", {})).rejects.toMatchObject({
      code: "job_failed",
    });
  });

  it("marks an unreachable service as offline", async () => {
    const { fetch } = recordingFetch(async () => {
      throw new Error("ECONNREFUSED");
    });
    const client = createCinemaClient({ baseUrl: "http://render.test", fetch });
    const error = await client.requestSegment("abc", {}).catch((caught: unknown) => caught);
    expect(isOfflineError(error)).toBe(true);
  });

  it("reports non-2xx responses as http errors", async () => {
    const { fetch } = recordingFetch(() => response(500, { error: "nope" }));
    const client = createCinemaClient({ baseUrl: "http://render.test", fetch });
    await expect(client.requestSegment("abc", {})).rejects.toMatchObject({
      code: "http",
      status: 500,
    });
  });
});

describe("manifest and export requests", () => {
  it("builds segment refs with URLs, cache flags and event times", () => {
    const { script, segments } = cinemaFixtures();
    const cached = new Set([segments[0]?.key ?? ""]);
    const manifest = buildManifest(script, segments, "http://render.test/", {
      cachedKeys: cached,
    });

    expect(manifest.scriptHash).toMatch(/^[0-9a-f]{64}$/u);
    expect(manifest.segments).toHaveLength(segments.length);
    expect(manifest.segments[0]?.url).toBe(
      `http://render.test/v1/segments/${segments[0]?.key}.mp4`,
    );
    expect(manifest.segments[0]?.posterUrl).toBe(
      `http://render.test/v1/segments/${segments[0]?.key}.jpg`,
    );
    expect(manifest.segments[0]?.cached).toBe(true);
    expect(manifest.segments[1]?.cached).toBe(false);
    expect(manifest.segments[0]?.eventTimesMs[0]).toEqual({ seq: 0, ms: 0 });
    expect(manifest.durationMs).toBe(2_640);
  });

  it("posts a complete export request and returns its job id", async () => {
    const { script, segments } = cinemaFixtures();
    const manifest = buildManifest(script, segments, "http://render.test");
    const exportRequest = buildExportRequest(manifest);
    const { fetch, calls } = recordingFetch(() =>
      response(202, { jobId: "export-1" }),
    );
    const client = createCinemaClient({
      baseUrl: "http://render.test",
      fetch,
    });

    const result = await client.requestExport(exportRequest);
    expect(result).toEqual({ jobId: "export-1" });
    expect(calls[0]?.url).toBe("http://render.test/v1/exports");
    expect(calls[0]?.init?.body).toContain("\"keys\"");
  });
});
