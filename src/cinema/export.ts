/**
 * Export request and browser download helper (P1).
 *
 * Export stitches cache-resident segments with ffmpeg. It is only offered
 * when every needed segment key and URL is known; a missing key disables the
 * action rather than producing a partial video.
 */

import { CINEMA_SCHEMA_VERSION } from "./types";
import type {
  CinemaCanvas,
  CinemaDivergence,
  CinemaManifest,
  CinemaProvenance,
  CinemaTheme,
} from "./types";

export type CinemaExportLane = "baseline" | "challenger";

export type CinemaExportLaneRef = {
  readonly lane: CinemaExportLane;
  readonly keys: readonly string[];
  readonly title?: string;
};

export type CinemaExportChapter = {
  readonly title: string;
  readonly startMs: number;
};

export type CinemaExportRequest = {
  readonly schemaVersion: typeof CINEMA_SCHEMA_VERSION;
  readonly lanes: readonly CinemaExportLaneRef[];
  readonly keys: readonly string[];
  readonly chapters: readonly CinemaExportChapter[];
  readonly canvas: CinemaCanvas;
  readonly theme: CinemaTheme;
  readonly provenance: CinemaProvenance;
  readonly divergence?: CinemaDivergence;
};

export type CinemaExportAvailability = {
  readonly enabled: boolean;
  readonly missingKeys: readonly string[];
  readonly totalSegments: number;
};

export type CinemaExportAvailabilityOptions = {
  /** Offline export needs every segment in the client cache. */
  readonly requireCached?: boolean;
};

function isBlank(value: string): boolean {
  return value.trim().length === 0;
}

/** Whether an export can be requested, and which keys are missing. */
export function exportAvailability(
  manifest: Pick<CinemaManifest, "segments">,
  options: CinemaExportAvailabilityOptions = {},
): CinemaExportAvailability {
  const missing: string[] = [];
  for (const segment of manifest.segments) {
    const keyMissing = isBlank(segment.key);
    const urlMissing = isBlank(segment.url);
    const cacheMissing = options.requireCached === true && !segment.cached;
    if (keyMissing || urlMissing || cacheMissing) {
      missing.push(segment.key);
    }
  }
  return {
    enabled: manifest.segments.length > 0 && missing.length === 0,
    missingKeys: missing,
    totalSegments: manifest.segments.length,
  };
}

export type CinemaExportErrorCode = "incomplete";

export class CinemaExportError extends Error {
  readonly code: CinemaExportErrorCode;
  readonly missingKeys: readonly string[];

  constructor(
    code: CinemaExportErrorCode,
    message: string,
    missingKeys: readonly string[],
  ) {
    super(message);
    this.name = "CinemaExportError";
    this.code = code;
    this.missingKeys = missingKeys;
  }
}

/** Chapter points at each segment plus the divergence, when present. */
export function defaultChapters(
  manifest: Pick<CinemaManifest, "segments" | "divergence">,
): readonly CinemaExportChapter[] {
  const chapters: CinemaExportChapter[] = manifest.segments.map((segment) => ({
    title: `Step ${String(segment.startSeq)}`,
    startMs: segment.startMs,
  }));

  const divergence = manifest.divergence;
  if (divergence !== undefined) {
    const segment = manifest.segments.find(
      (candidate) =>
        divergence.seq >= candidate.startSeq && divergence.seq <= candidate.endSeq,
    );
    if (segment !== undefined) {
      const eventTime = segment.eventTimesMs.find(
        (entry) => entry.seq === divergence.seq,
      );
      chapters.push({
        title: "Divergence",
        startMs: segment.startMs + (eventTime?.ms ?? 0),
      });
    }
  }

  return chapters.sort((left, right) => left.startMs - right.startMs);
}

export type CinemaExportOptions = {
  readonly lanes?: readonly CinemaExportLaneRef[];
  readonly chapters?: readonly CinemaExportChapter[];
  readonly requireCached?: boolean;
};

/**
 * Build the request body for `POST /v1/exports`. Throws when a key is
 * incomplete so callers disable the button instead of exporting a hole.
 */
export function buildExportRequest(
  manifest: CinemaManifest,
  options: CinemaExportOptions = {},
): CinemaExportRequest {
  const availability = exportAvailability(manifest, {
    ...(options.requireCached === undefined
      ? {}
      : { requireCached: options.requireCached }),
  });
  if (!availability.enabled) {
    throw new CinemaExportError(
      "incomplete",
      `export needs every segment key and URL (${String(
        availability.missingKeys.length,
      )} missing)`,
      availability.missingKeys,
    );
  }

  const keys = manifest.segments.map((segment) => segment.key);
  const lanes: readonly CinemaExportLaneRef[] =
    options.lanes ?? [{ lane: "baseline", keys, title: "Baseline" }];
  const chapters = options.chapters ?? defaultChapters(manifest);

  return {
    schemaVersion: CINEMA_SCHEMA_VERSION,
    lanes,
    keys,
    chapters,
    canvas: manifest.canvas,
    theme: manifest.theme,
    provenance: manifest.provenance,
    ...(manifest.divergence === undefined
      ? {}
      : { divergence: manifest.divergence }),
  };
}

export type CinemaDownloadAnchor = {
  href: string;
  download: string;
  click(): void;
};

export type CinemaDownloadDeps = {
  createObjectURL(blob: unknown): string;
  revokeObjectURL(url: string): void;
  createAnchor(): CinemaDownloadAnchor;
};

/** Browser defaults; kept in one place so tests can inject a fake. */
export function browserDownloadDeps(): CinemaDownloadDeps {
  return {
    createObjectURL: (blob) => URL.createObjectURL(blob as Blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    createAnchor: () => document.createElement("a"),
  };
}

/** Trigger a download for `blob` without leaking the object URL. */
export function downloadExport(
  blob: unknown,
  filename: string,
  deps: CinemaDownloadDeps = browserDownloadDeps(),
): void {
  const url = deps.createObjectURL(blob);
  try {
    const anchor = deps.createAnchor();
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
  } finally {
    deps.revokeObjectURL(url);
  }
}
