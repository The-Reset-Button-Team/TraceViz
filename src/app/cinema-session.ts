/**
 * Workbench <-> Cinema adapter.
 *
 * Pure helpers that turn the current `Session` into baseline/challenger
 * CinemaScripts and manifests, choose the segment to show, gate exports and
 * build narration captions. No DOM, no timers and no algorithm state: the
 * Workbench UI and the pure tests share exactly these decisions.
 */

import {
  buildCinemaScript,
  buildExportRequest,
  buildManifest,
  defaultChapters,
  exportAvailability,
  manifestEventTimes,
  planSegments,
  prefetchOrder,
  timeAtSeq,
} from "../cinema";
import type {
  CinemaEventTime,
  CinemaExportAvailability,
  CinemaExportRequest,
  CinemaForkMark,
  CinemaManifest,
  CinemaScript,
  CinemaSegment,
  CinemaSegmentRef,
  CinemaTheme,
} from "../cinema";
import type { TrustLabel } from "../vta/types";
import type { Run } from "../vta/types";
import { currentRun, narrationNotes, type Session } from "./run-session";

export type CinemaLaneName = "baseline" | "challenger";

export type CinemaLanePlan = {
  readonly lane: CinemaLaneName;
  /** Trust label shown on the rail header (never upgraded). */
  readonly title: string;
  readonly script: CinemaScript;
  readonly segments: readonly CinemaSegment[];
  readonly manifest: CinemaManifest;
  readonly eventTimes: readonly CinemaEventTime[];
};

export type CinemaPlans = {
  readonly baseline: CinemaLanePlan;
  readonly challenger: CinemaLanePlan;
};

export type CinemaPlanResult =
  | { readonly ok: true; readonly plans: CinemaPlans }
  | { readonly ok: false; readonly message: string };

const TRUST_LABEL_PATTERN =
  /^(Reference|Stopped: step limit|Passes checks \(\d+ inputs\)|Fails: .+ @ step \d+|Error: .+)$/u;

/**
 * `Session.label` is deliberately broader than the trace `TrustLabel` union
 * ("Not checked", "Reference code, edited input"). Video provenance accepts
 * only the union, so map honestly instead of claiming a pass that was not
 * checked: anything unverified becomes a Reference of the same code path or an
 * explicit Error label.
 */
export function toTrustLabel(label: string): TrustLabel {
  const trimmed = label.trim();
  if (TRUST_LABEL_PATTERN.test(trimmed)) {
    return trimmed as TrustLabel;
  }
  if (trimmed.startsWith("Error")) {
    return `Error: ${trimmed}`;
  }
  if (trimmed.startsWith("Stopped")) {
    return "Stopped: step limit";
  }
  return "Reference";
}

type EnvRecord = Readonly<Record<string, string | undefined>>;

/** Mirrors `cinemaConfig()` for tests and non-Vite callers. */
export function cinemaEnabledFromEnv(env?: EnvRecord): boolean {
  return env?.["VITE_CINEMA_ENABLED"] !== "false";
}

/** Study harness is opt-in (docs/CINEMA.md, "Study harness"). */
export function studyModeFromEnv(env?: EnvRecord, search?: string): boolean {
  const value = env?.["VITE_STUDY_MODE"];
  if (value === "true") return true;
  if (value === "false") return false;
  // Dev/screenshot fallback when the Vite env file is not present.
  if (search !== undefined) {
    return new URLSearchParams(search).get("study") === "1";
  }
  if (typeof window !== "undefined" && typeof window.location !== "undefined") {
    return new URLSearchParams(window.location.search).get("study") === "1";
  }
  return false;
}

export const DEFAULT_STUDY_SALT = "traceviz-local-study-v1";

export function studySaltFromEnv(env?: EnvRecord): string {
  const value = env?.["VITE_STUDY_SALT"];
  return value === undefined || value.trim().length === 0
    ? DEFAULT_STUDY_SALT
    : value;
}

/** Split beside the stage above 1200px; tabs below it. */
export function chooseStageLayout(width: number): "split" | "tabs" {
  return width >= 1200 ? "split" : "tabs";
}

function parentRun(session: Session, run: Run): Run | undefined {
  const parent = run.parent;
  if (parent === undefined) {
    return undefined;
  }
  return session.tree.runs[parent.runId];
}

/** Provenance fork mark, if this challenger came from a fork or edit. */
export function forkMarkFor(session: Session, run: Run): CinemaForkMark | undefined {
  const parent = run.parent;
  if (parent === undefined) {
    return undefined;
  }
  const before = parentRun(session, run);
  const last = run.overrides[run.overrides.length - 1];
  const programChanged =
    before !== undefined && before.program !== run.program;
  const kind: CinemaForkMark["kind"] = programChanged
    ? "code"
    : last?.kind === "data"
      ? "data"
      : last?.kind === "decision"
        ? "decision"
        : "code";
  const action =
    kind === "data"
      ? "Value changed"
      : kind === "decision"
        ? "Decision flipped"
        : "Code edited";
  return {
    seq: parent.seq,
    kind,
    summary: `${action} at step ${String(parent.seq + 1)}`,
  };
}

function lanePlan(
  lane: CinemaLaneName,
  run: Run,
  label: string,
  session: Session,
  theme: CinemaTheme,
  baseUrl: string,
  extras: { fork?: CinemaForkMark; divergenceSeq?: number },
): CinemaLanePlan {
  const notes = narrationNotes(session);
  const script = buildCinemaScript(
    {
      run,
      packId: session.pack.id,
      template: session.pack.template,
      theme,
      programId: session.program.id,
      label: toTrustLabel(label),
      validationOk:
        lane === "baseline" ? session.baselineValidation.ok : session.validation.ok,
      ...(extras.fork === undefined ? {} : { fork: extras.fork }),
      ...(extras.divergenceSeq === undefined
        ? {}
        : { divergence: { seq: extras.divergenceSeq } }),
    },
    { notes },
  );
  const segments = planSegments(script);
  const manifest = buildManifest(script, segments, baseUrl);
  return {
    lane,
    title: label,
    script,
    segments,
    manifest,
    eventTimes: manifestEventTimes(manifest),
  };
}

// `planSegments` is imported with the other cinema helpers above.

/** Build both lane plans from the current session. */
export function buildCinemaPlans(
  session: Session,
  theme: CinemaTheme,
  baseUrl: string,
): CinemaPlans {
  const challengerRun = currentRun(session);
  const fork = forkMarkFor(session, challengerRun);
  const divergenceSeq =
    session.divergence === null ? undefined : session.divergence.seq;
  return {
    baseline: lanePlan(
      "baseline",
      session.baseline,
      session.baselineLabel,
      session,
      theme,
      baseUrl,
      {},
    ),
    challenger: lanePlan(
      "challenger",
      challengerRun,
      session.label,
      session,
      theme,
      baseUrl,
      {
        ...(fork === undefined ? {} : { fork }),
        ...(divergenceSeq === undefined ? {} : { divergenceSeq }),
      },
    ),
  };
}

/** Never let a Cinema build failure block the SVG workbench. */
export function safeCinemaPlans(
  session: Session,
  theme: CinemaTheme,
  baseUrl: string,
): CinemaPlanResult {
  try {
    return { ok: true, plans: buildCinemaPlans(session, theme, baseUrl) };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Cinema could not start",
    };
  }
}

// --------------------------------------------------------------- timeline

export function timeAtSeqForPlan(plan: CinemaLanePlan, seq: number): number {
  return timeAtSeq(plan.eventTimes, seq);
}

export type CinemaSegmentCursor = {
  readonly index: number;
  readonly segment: CinemaSegment;
  readonly ref: CinemaSegmentRef;
  /** Time within the segment MP4, clamped to its duration. */
  readonly localMs: number;
  /** True when the lane's timeline has ended and should hold its last frame. */
  readonly finished: boolean;
};

/** Segment on screen at a semantic time; finished lanes hold their last frame. */
export function laneSegmentAtTime(
  plan: CinemaLanePlan,
  ms: number,
): CinemaSegmentCursor | null {
  if (plan.segments.length === 0) {
    return null;
  }
  const clamped = Math.max(0, ms);
  let index = plan.segments.length - 1;
  for (let candidate = 0; candidate < plan.segments.length; candidate += 1) {
    const segment = plan.segments[candidate];
    if (segment !== undefined && clamped < segment.startMs + segment.durationMs) {
      index = candidate;
      break;
    }
  }
  const segment = plan.segments[index];
  const ref = plan.manifest.segments[index];
  if (segment === undefined || ref === undefined) {
    return null;
  }
  return {
    index,
    segment,
    ref,
    localMs: Math.max(0, Math.min(clamped - segment.startMs, segment.durationMs)),
    finished: clamped >= plan.manifest.durationMs,
  };
}

export function nextSegmentRef(
  plan: CinemaLanePlan,
  index: number,
): CinemaSegmentRef | null {
  return plan.manifest.segments[index + 1] ?? null;
}

/** The longer lane owns the shared clock so neither lane ends early. */
export function masterManifest(plans: CinemaPlans): CinemaManifest {
  return plans.challenger.manifest.durationMs >= plans.baseline.manifest.durationMs
    ? plans.challenger.manifest
    : plans.baseline.manifest;
}

// --------------------------------------------------------------- segments

export type CinemaSegmentRequest = {
  readonly key: string;
  readonly script: CinemaScript;
  readonly segment: CinemaSegment;
};

/** One entry per content-addressed key, so shared prefixes are requested once. */
export function segmentRegistry(
  plans: CinemaPlans,
): ReadonlyMap<string, CinemaSegmentRequest> {
  const registry = new Map<string, CinemaSegmentRequest>();
  for (const plan of [plans.baseline, plans.challenger]) {
    for (const segment of plan.segments) {
      if (!registry.has(segment.key)) {
        registry.set(segment.key, {
          key: segment.key,
          script: plan.script,
          segment,
        });
      }
    }
  }
  return registry;
}

export function uniqueSegmentKeys(plans: CinemaPlans): readonly string[] {
  return [...segmentRegistry(plans).keys()];
}

export type CinemaPrefetchArgs = {
  readonly cursorSeq?: number;
  readonly divergenceSeq?: number;
  readonly firstVisibleSeq?: number;
};

/**
 * Prefetch order across both lanes: first visible, divergence-adjacent, then
 * ahead of the cursor (docs/CINEMA.md). Shared keys are coalesced.
 */
export function prefetchRequests(
  plans: CinemaPlans,
  args: CinemaPrefetchArgs = {},
): readonly CinemaSegmentRequest[] {
  const registry = segmentRegistry(plans);
  const ordered: CinemaSegmentRequest[] = [];
  const seen = new Set<string>();
  const options = {
    ...(args.cursorSeq === undefined ? {} : { cursorSeq: args.cursorSeq }),
    ...(args.divergenceSeq === undefined
      ? {}
      : { divergenceSeq: args.divergenceSeq }),
    ...(args.firstVisibleSeq === undefined
      ? {}
      : { firstVisibleSeq: args.firstVisibleSeq }),
  };
  for (const plan of [plans.baseline, plans.challenger]) {
    for (const segment of prefetchOrder(plan.segments, options)) {
      if (seen.has(segment.key)) {
        continue;
      }
      seen.add(segment.key);
      const entry = registry.get(segment.key);
      if (entry !== undefined) {
        ordered.push(entry);
      }
    }
  }
  return ordered;
}

/**
 * Renderer input for one segment: a CinemaScript whose frames are exactly the
 * planned segment frames (source frame + transitions). This matches the
 * content-addressed key, which is computed from those same frames.
 */
export function segmentScriptFor(request: CinemaSegmentRequest): CinemaScript {
  return { ...request.script, frames: request.segment.frames };
}

export function requestsForKeys(
  plans: CinemaPlans,
  keys: readonly string[],
): readonly CinemaSegmentRequest[] {
  const registry = segmentRegistry(plans);
  const requests: CinemaSegmentRequest[] = [];
  for (const key of keys) {
    const entry = registry.get(key);
    if (entry !== undefined) {
      requests.push(entry);
    }
  }
  return requests;
}

export function firstSegmentKey(plan: CinemaLanePlan): string | null {
  return plan.manifest.segments[0]?.key ?? null;
}

// ----------------------------------------------------------------- export

export type CinemaExportSide = "baseline" | "challenger" | "side-by-side";

export function exportFilename(side: CinemaExportSide): string {
  return `traceviz-cinema-${side}.mp4`;
}

export function exportDownloadUrl(baseUrl: string, jobId: string): string {
  return `${baseUrl.replace(/\/+$/u, "")}/v1/exports/${encodeURIComponent(jobId)}.mp4`;
}

function uniqueSegments(
  segments: readonly CinemaSegmentRef[],
): readonly CinemaSegmentRef[] {
  const seen = new Set<string>();
  const unique: CinemaSegmentRef[] = [];
  for (const segment of segments) {
    if (!seen.has(segment.key)) {
      seen.add(segment.key);
      unique.push(segment);
    }
  }
  return unique;
}

/** Side-by-side exports key off the challenger's provenance and divergence. */
export function exportManifest(
  side: CinemaExportSide,
  plans: CinemaPlans,
): CinemaManifest {
  if (side === "baseline") {
    return plans.baseline.manifest;
  }
  if (side === "challenger") {
    return plans.challenger.manifest;
  }
  return {
    ...plans.challenger.manifest,
    segments: uniqueSegments([
      ...plans.baseline.manifest.segments,
      ...plans.challenger.manifest.segments,
    ]),
  };
}

export type CinemaExportGate = {
  readonly enabled: boolean;
  readonly missingKeys: readonly string[];
  readonly totalSegments: number;
  readonly reason: string | null;
};

/**
 * Export needs the service (or a fully cached set) and every needed key.
 * `readyKeys` are segments the client has confirmed; the Workbench never
 * exports a hole.
 */
export function exportGate(
  side: CinemaExportSide,
  plans: CinemaPlans,
  readyKeys: ReadonlySet<string>,
  serviceOk: boolean,
): CinemaExportGate {
  const manifest = exportManifest(side, plans);
  const cached: CinemaManifest = {
    ...manifest,
    segments: manifest.segments.map((segment) => ({
      ...segment,
      cached: readyKeys.has(segment.key),
    })),
  };
  const availability: CinemaExportAvailability = exportAvailability(cached, {
    requireCached: true,
  });
  if (!serviceOk) {
    return {
      enabled: false,
      missingKeys: availability.missingKeys,
      totalSegments: availability.totalSegments,
      reason: "Cinema unavailable; SVG only.",
    };
  }
  return {
    enabled: availability.enabled,
    missingKeys: availability.missingKeys,
    totalSegments: availability.totalSegments,
    reason: availability.enabled
      ? null
      : `Needs ${String(availability.missingKeys.length)} more segment${
          availability.missingKeys.length === 1 ? "" : "s"
        }.`,
  };
}

/** Request body for one export choice. Chapters include the divergence. */
export function exportRequestFor(
  side: CinemaExportSide,
  plans: CinemaPlans,
): CinemaExportRequest {
  const manifest = exportManifest(side, plans);
  const baselineKeys = plans.baseline.segments.map((segment) => segment.key);
  const challengerKeys = plans.challenger.segments.map((segment) => segment.key);
  const lanes =
    side === "baseline"
      ? [{ lane: "baseline" as const, keys: baselineKeys, title: "Baseline" }]
      : side === "challenger"
        ? [
            {
              lane: "challenger" as const,
              keys: challengerKeys,
              title: "Challenger",
            },
          ]
        : [
            { lane: "baseline" as const, keys: baselineKeys, title: "Baseline" },
            {
              lane: "challenger" as const,
              keys: challengerKeys,
              title: "Challenger",
            },
          ];
  return buildExportRequest(manifest, {
    lanes,
    chapters: defaultChapters(
      side === "baseline" ? plans.baseline.manifest : plans.challenger.manifest,
    ),
  });
}

// --------------------------------------------------------------- captions

function vttTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1_000);
  const millis = safe % 1_000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0",
  )}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

/**
 * WebVTT sidecar for one segment, rebased to the segment MP4 (the manifest
 * remaps segments onto the global timeline). Captions are the trace narration.
 */
export function buildSegmentVtt(segment: CinemaSegment): string {
  const lines: string[] = ["WEBVTT", ""];
  const frames = segment.frames;
  for (let index = 0; index < frames.length; index += 1) {
    const frame = frames[index];
    // The source frame repeats the previous segment's last transition; only
    // the first segment publishes seq 0 (same rule as manifest event times).
    if (index === 0 && segment.startSeq !== 0) {
      continue;
    }
    if (frame === undefined || frame.narration.trim().length === 0) {
      continue;
    }
    const start = frame.startMs;
    const end = frames[index + 1]?.startMs ?? segment.durationMs;
    if (end <= start) {
      continue;
    }
    lines.push(`${vttTime(start)} --> ${vttTime(end)}`, frame.narration, "");
  }
  return lines.join("\n");
}

// ----------------------------------------------------------------- status

export type CinemaServiceState = "probing" | "online" | "offline";

export function cinemaStatusText(
  state: CinemaServiceState,
  readyCount: number,
  totalCount: number,
): string {
  if (state === "probing") {
    return "Checking Cinema service";
  }
  if (state === "offline") {
    return "Cinema unavailable; SVG only";
  }
  if (totalCount === 0) {
    return "No segments to render";
  }
  if (readyCount >= totalCount) {
    return "Cinema ready";
  }
  return `${String(readyCount)} of ${String(totalCount)} segments ready`;
}
