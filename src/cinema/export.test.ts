import { describe, expect, it } from "vitest";
import { buildManifest } from "./client";
import type { CinemaDownloadAnchor } from "./export";
import {
  buildExportRequest,
  CinemaExportError,
  defaultChapters,
  downloadExport,
  exportAvailability,
} from "./export";
import { makeInput, makeRun } from "./fixtures";
import { buildCinemaScript } from "./script";
import { planSegments } from "./segments";
import type { CinemaManifest } from "./types";

function cinemaManifest(): CinemaManifest {
  const run = makeRun({ compareCount: 12 });
  const script = buildCinemaScript(
    makeInput(run, { divergence: { seq: 11, baselineSeq: 11 } }),
  );
  const segments = planSegments(script);
  return buildManifest(script, segments, "http://render.test");
}

function withoutKey(manifest: CinemaManifest, key: string): CinemaManifest {
  return {
    ...manifest,
    segments: manifest.segments.map((segment) =>
      segment.key === key ? { ...segment, key: "" } : segment,
    ),
  };
}

describe("export gating", () => {
  it("is enabled when every segment key and URL is present", () => {
    const availability = exportAvailability(cinemaManifest());
    expect(availability.enabled).toBe(true);
    expect(availability.missingKeys).toEqual([]);
    expect(availability.totalSegments).toBe(2);
  });

  it("is disabled when a segment key is missing", () => {
    const manifest = cinemaManifest();
    const broken = withoutKey(manifest, manifest.segments[0]?.key ?? "");
    const availability = exportAvailability(broken);

    expect(availability.enabled).toBe(false);
    expect(availability.missingKeys).toEqual([""]);
    expect(() => buildExportRequest(broken)).toThrow(CinemaExportError);
    try {
      buildExportRequest(broken);
    } catch (error) {
      expect(error).toMatchObject({ code: "incomplete", missingKeys: [""] });
    }
  });

  it("is disabled when a segment URL is blank", () => {
    const manifest = cinemaManifest();
    const broken: CinemaManifest = {
      ...manifest,
      segments: manifest.segments.map((segment, index) =>
        index === 0 ? { ...segment, url: "  " } : segment,
      ),
    };
    expect(exportAvailability(broken).enabled).toBe(false);
  });

  it("requires cached segments for an offline export", () => {
    const manifest = cinemaManifest();
    expect(
      exportAvailability(manifest, { requireCached: true }).enabled,
    ).toBe(false);
    expect(
      exportAvailability(manifest, { requireCached: true }).missingKeys,
    ).toHaveLength(2);
  });

  it("is disabled for an empty manifest", () => {
    const script = buildCinemaScript(makeInput(makeRun({ compareCount: 0 })));
    const empty = buildManifest(script, [], "http://render.test");
    expect(exportAvailability(empty).enabled).toBe(false);
  });
});

describe("buildExportRequest", () => {
  it("carries lanes, keys, chapters and divergence", () => {
    const manifest = cinemaManifest();
    const request = buildExportRequest(manifest);

    expect(request.schemaVersion).toBe(manifest.schemaVersion);
    expect(request.keys).toEqual(manifest.segments.map((segment) => segment.key));
    expect(request.lanes).toHaveLength(1);
    expect(request.lanes[0]?.keys).toEqual(request.keys);
    expect(request.divergence).toEqual({ seq: 11, baselineSeq: 11 });
    expect(request.chapters.some((chapter) => chapter.title === "Divergence")).toBe(
      true,
    );
  });

  it("accepts caller-provided lanes and chapters", () => {
    const manifest = cinemaManifest();
    const request = buildExportRequest(manifest, {
      lanes: [
        { lane: "baseline", keys: [manifest.segments[0]?.key ?? ""] },
        { lane: "challenger", keys: [manifest.segments[1]?.key ?? ""] },
      ],
      chapters: [{ title: "Intro", startMs: 0 }],
    });
    expect(request.lanes).toHaveLength(2);
    expect(request.chapters).toEqual([{ title: "Intro", startMs: 0 }]);
  });

  it("derives chapters from segment starts and the divergence", () => {
    const chapters = defaultChapters(cinemaManifest());
    expect(chapters[0]).toEqual({ title: "Step 0", startMs: 0 });
    expect(chapters.at(-1)).toEqual({ title: "Divergence", startMs: 2_200 });
    expect(chapters.map((chapter) => chapter.startMs)).toEqual(
      [...chapters.map((chapter) => chapter.startMs)].sort((a, b) => a - b),
    );
  });
});

describe("downloadExport", () => {
  it("clicks a temporary anchor and always revokes the URL", () => {
    let anchor: CinemaDownloadAnchor | undefined;
    const revoked: string[] = [];
    let clicks = 0;

    downloadExport({ bytes: 1 }, "cinema.mp4", {
      createObjectURL: () => "blob:cinema",
      revokeObjectURL: (url) => revoked.push(url),
      createAnchor: () => {
        anchor = {
          href: "",
          download: "",
          click: () => {
            clicks += 1;
          },
        };
        return anchor;
      },
    });

    expect(anchor).toMatchObject({ href: "blob:cinema", download: "cinema.mp4" });
    expect(clicks).toBe(1);
    expect(revoked).toEqual(["blob:cinema"]);
  });

  it("revokes the URL even when the click throws", () => {
    const revoked: string[] = [];
    expect(() =>
      downloadExport({}, "cinema.mp4", {
        createObjectURL: () => "blob:cinema",
        revokeObjectURL: (url) => revoked.push(url),
        createAnchor: () => ({
          href: "",
          download: "",
          click: () => {
            throw new Error("blocked");
          },
        }),
      }),
    ).toThrow("blocked");
    expect(revoked).toEqual(["blob:cinema"]);
  });
});
