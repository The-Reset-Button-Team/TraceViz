/**
 * Cinema contract (P0).
 *
 * A CinemaScript is a data-only render script built from a validated Run:
 * the SVG/replay layer computes SceneViews and recipes, and the optional
 * Python/Manim service only draws them. The video is downstream of src/vta and
 * never authoritative. See docs/CINEMA.md.
 */

import type { Recipe } from "../render/recipes";
import type { SceneView, TemplateKind } from "../render/templates/types";
import type { EventType, Run, TrustLabel } from "../vta/types";

export const CINEMA_SCHEMA_VERSION = "cinema/v1" as const;
export const CINEMA_FPS = 30;
export const CINEMA_SEGMENT_EVENTS = 10;
export const CINEMA_SEGMENT_MS = 5_000;

/** Bumped whenever the TS-side script/scene output changes shape. */
export const CINEMA_RENDERER_VERSION = "traceviz-cinema/6" as const;
/** Bumped whenever the layout adapter changes. */
export const CINEMA_LAYOUT_VERSION = "layout/v6" as const;
/** Fixed 16:9 canvas; the service never chooses its own size. */
export const CINEMA_CANVAS_WIDTH = 1_280;
export const CINEMA_CANVAS_HEIGHT = 720;
/** A lane further than this from the master clock is snapped back. */
export const CINEMA_DRIFT_RESYNC_MS = 100;
/** The only speeds the transport offers. */
export const CINEMA_SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;
export type CinemaSpeed = (typeof CINEMA_SPEEDS)[number];

export type CinemaTheme = "light" | "dark";
export type CinemaCanvas = {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
};

export type CinemaEvent = {
  readonly type: EventType;
  readonly payload: Readonly<Record<string, unknown>>;
};

/**
 * One semantic step. In a CinemaScript `startMs` is absolute from the run
 * start; segment planners rebase the frames they own to the segment start.
 */
export type CinemaFrame = {
  readonly seq: number;
  readonly startMs: number;
  readonly durationMs: number;
  readonly scene: SceneView;
  readonly event: CinemaEvent | null;
  readonly recipe: Pick<Recipe, "kind" | "durationMs" | "easing">;
  readonly narration: string;
  readonly changedIds: readonly string[];
  /** Canonical hash of the replayed state at this step. */
  readonly stateHash: string;
};

export type CinemaProvenance = {
  readonly runId: string;
  readonly programId?: string;
  readonly packId: string;
  readonly template: TemplateKind;
  readonly label: TrustLabel;
  readonly validationOk: boolean;
  readonly validationHash?: string;
  /** Literal reminder that the video is not the proof. */
  readonly authoritative: "svg";
};

export type CinemaForkMark = {
  readonly seq: number;
  readonly kind: "data" | "decision" | "code";
  readonly summary: string;
};

export type CinemaDivergence = {
  readonly seq: number;
  readonly baselineSeq?: number;
};

export type CinemaScript = {
  readonly schemaVersion: typeof CINEMA_SCHEMA_VERSION;
  readonly rendererVersion: string;
  readonly layoutVersion: string;
  readonly recipesHash: string;
  readonly theme: CinemaTheme;
  readonly canvas: CinemaCanvas;
  readonly provenance: CinemaProvenance;
  readonly frames: readonly CinemaFrame[];
  readonly fork?: CinemaForkMark;
  readonly divergence?: CinemaDivergence;
};

export type CinemaSegmentFrame = CinemaFrame;

export type CinemaSegment = {
  readonly index: number;
  readonly key: string;
  readonly startSeq: number;
  readonly endSeq: number;
  readonly startMs: number;
  readonly durationMs: number;
  readonly frames: readonly CinemaSegmentFrame[];
};

export type CinemaEventTime = { readonly seq: number; readonly ms: number };

export type CinemaSegmentRef = {
  readonly key: string;
  readonly startSeq: number;
  readonly endSeq: number;
  readonly startMs: number;
  readonly durationMs: number;
  readonly url: string;
  readonly posterUrl?: string;
  readonly cached: boolean;
  readonly eventTimesMs: readonly CinemaEventTime[];
};

export type CinemaManifest = {
  readonly schemaVersion: typeof CINEMA_SCHEMA_VERSION;
  readonly scriptHash: string;
  readonly canvas: CinemaCanvas;
  readonly theme: CinemaTheme;
  readonly provenance: CinemaProvenance;
  readonly segments: readonly CinemaSegmentRef[];
  readonly durationMs: number;
  readonly fork?: CinemaForkMark;
  readonly divergence?: CinemaDivergence;
};

export type CinemaJobStatus =
  | "queued"
  | "rendering"
  | "ready"
  | "failed"
  | "cancelled";

export type CinemaJob = {
  readonly id: string;
  readonly key?: string;
  readonly status: CinemaJobStatus;
  readonly progress: number;
  readonly error?: string;
  readonly url?: string;
};

export type SegmentKeyInput = {
  readonly schemaVersion: typeof CINEMA_SCHEMA_VERSION;
  readonly rendererVersion: string;
  readonly template: TemplateKind;
  readonly theme: CinemaTheme;
  readonly layoutVersion: string;
  readonly recipesHash: string;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly stateBefore: unknown;
  readonly events: readonly unknown[];
  /** Narration is burned into the video, so a note change must miss the cache. */
  readonly narrationHash?: string;
};

export type CinemaTelemetryEvent =
  | { readonly kind: "health"; readonly ok: boolean; readonly ms: number }
  | { readonly kind: "segment_requested"; readonly key: string }
  | { readonly kind: "first_frame"; readonly ms: number }
  | { readonly kind: "segment_cache_hit"; readonly key: string }
  | { readonly kind: "fork_update"; readonly ms: number; readonly reused: number }
  | { readonly kind: "speed_change"; readonly speed: number }
  | { readonly kind: "seek"; readonly seq: number }
  | { readonly kind: "export"; readonly ms: number; readonly bytes: number }
  | { readonly kind: "playback_drift"; readonly ms: number }
  | { readonly kind: "dropped_frames"; readonly count: number };

export type CinemaSessionInput = {
  readonly run: Run;
  readonly packId: string;
  readonly template: TemplateKind;
  readonly theme: CinemaTheme;
  readonly programId?: string;
  readonly label: TrustLabel;
  readonly validationOk: boolean;
  readonly validationHash?: string;
  readonly fork?: CinemaForkMark;
  readonly divergence?: CinemaDivergence;
};
