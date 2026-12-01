/**
 * Cinema pane: the Manim video rail beside the authoritative SVG stage.
 *
 * The video is downstream of the trace: this component only presents the
 * segment MP4s planned by `src/cinema`, drives them from the one semantic
 * clock, and falls back to "Cinema unavailable; SVG only". The SVG workbench
 * never waits for it.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement } from "react";
import { Download, RefreshCw } from "lucide-react";
import {
  CINEMA_DRIFT_RESYNC_MS,
  cinemaConfig,
  createCinemaClient,
  createCinemaClock,
  downloadExport,
  isOfflineError,
} from "../cinema";
import type {
  CinemaClient,
  CinemaClock,
  CinemaClockState,
  CinemaExportRequest,
  CinemaSpeed,
  CinemaTheme,
} from "../cinema";
import {
  buildSegmentVtt,
  cinemaStatusText,
  exportDownloadUrl,
  exportFilename,
  exportGate,
  exportRequestFor,
  firstSegmentKey,
  laneSegmentAtTime,
  masterManifest,
  nextSegmentRef,
  prefetchRequests,
  requestsForKeys,
  safeCinemaPlans,
  segmentScriptFor,
  timeAtSeqForPlan,
  uniqueSegmentKeys,
  type CinemaExportGate,
  type CinemaExportSide,
  type CinemaLanePlan,
  type CinemaPlans,
  type CinemaSegmentRequest,
  type CinemaServiceState,
} from "./cinema-session";
import type { Session } from "./run-session";
import { Button } from "./ui";

type SegmentState = "queued" | "rendering" | "ready" | "error";

type SegmentStatus = {
  readonly state: SegmentState;
  readonly message?: string;
};

type HealthState = {
  readonly state: CinemaServiceState;
  readonly detail: string | null;
};

type ExportState = {
  readonly side: CinemaExportSide;
  readonly status: "requesting" | "rendering" | "downloading" | "done" | "error";
  readonly progress: number;
  readonly message: string;
};

export type CinemaPaneProps = {
  readonly session: Session;
  readonly theme: CinemaTheme;
  /** Shared state index (0 is before the first event). */
  readonly cursor: number;
  readonly playing: boolean;
  readonly speed: CinemaSpeed;
  readonly reducedMotion: boolean;
  /** Clock ticks move the shared SVG cursor; this must not pause playback. */
  readonly onSeek: (seq: number) => void;
  readonly onPlaybackEnd: () => void;
  readonly onAnnounce?: ((message: string) => void) | undefined;
  readonly renderUrl?: string | undefined;
};

const LANE_NAMES: Record<"baseline" | "challenger", string> = {
  baseline: "Baseline",
  challenger: "Challenger",
};

const EXPORT_SIDES: readonly CinemaExportSide[] = [
  "baseline",
  "challenger",
  "side-by-side",
];

function exportSideLabel(side: CinemaExportSide): string {
  if (side === "baseline") return "Baseline";
  if (side === "challenger") return "Challenger";
  return "Side by side";
}

type FrameCallbackVideo = {
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: unknown) => void,
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/** The frame callback lets a newly active slot show only once it has pixels. */
function frameVideo(video: HTMLVideoElement): FrameCallbackVideo {
  return video as unknown as FrameCallbackVideo;
}

/** Blob URL for a WebVTT sidecar; `undefined` when the runtime cannot blobs. */
function useVttUrl(text: string): string | undefined {
  const [url, setUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (
      text.length === 0 ||
      typeof Blob === "undefined" ||
      typeof URL === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      setUrl(undefined);
      return;
    }
    const objectUrl = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [text]);
  return url;
}

export function CinemaPane(props: CinemaPaneProps): ReactElement {
  const { session, theme, cursor, playing, speed, reducedMotion, renderUrl } = props;
  const config = useMemo(() => cinemaConfig(), []);
  const baseUrl = renderUrl ?? config.renderUrl;

  const [health, setHealth] = useState<HealthState>({
    state: "probing",
    detail: null,
  });
  const [healthAttempt, setHealthAttempt] = useState(0);
  const [statuses, setStatuses] = useState<Record<string, SegmentStatus>>({});
  const [clockState, setClockState] = useState<CinemaClockState>({
    timeMs: 0,
    seq: 0,
    playing: false,
    speed: 1,
    durationMs: 0,
  });
  const [startToken, setStartToken] = useState(0);
  const [exportState, setExportState] = useState<ExportState | null>(null);

  const result = useMemo(
    () => safeCinemaPlans(session, theme, baseUrl),
    [session, theme, baseUrl],
  );
  const plans: CinemaPlans | null = result.ok ? result.plans : null;
  const divergenceSeq =
    session.divergence === null ? null : session.divergence.seq;

  const client = useMemo<CinemaClient>(
    () =>
      createCinemaClient({
        baseUrl,
        timeoutMs: 1_500,
        pollIntervalMs: 250,
        maxPolls: 240,
      }),
    [baseUrl],
  );

  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const inFlightRef = useRef(new Set<string>());
  const clockRef = useRef<CinemaClock | null>(null);
  const lastClockSeqRef = useRef(0);
  const endNotifiedRef = useRef(false);
  const startedRef = useRef(false);

  const callbacksRef = useRef({
    onSeek: props.onSeek,
    onPlaybackEnd: props.onPlaybackEnd,
    onAnnounce: props.onAnnounce,
  });
  callbacksRef.current = {
    onSeek: props.onSeek,
    onPlaybackEnd: props.onPlaybackEnd,
    onAnnounce: props.onAnnounce,
  };

  const setStatus = useCallback((key: string, status: SegmentStatus): void => {
    setStatuses((current) => ({ ...current, [key]: status }));
  }, []);

  const ensure = useCallback(
    async (requests: readonly CinemaSegmentRequest[], force = false): Promise<void> => {
      for (const request of requests) {
        if (inFlightRef.current.has(request.key)) {
          continue;
        }
        const current = statusesRef.current[request.key];
        if (
          !force &&
          (current?.state === "ready" ||
            current?.state === "queued" ||
            current?.state === "rendering")
        ) {
          continue;
        }
        inFlightRef.current.add(request.key);
        setStatus(request.key, { state: "queued" });
        const timer = setTimeout(() => {
          if (inFlightRef.current.has(request.key)) {
            setStatus(request.key, { state: "rendering" });
          }
        }, 350);
        try {
          await client.requestSegment(request.key, segmentScriptFor(request));
          clearTimeout(timer);
          setStatus(request.key, { state: "ready" });
        } catch (error) {
          clearTimeout(timer);
          const message = isOfflineError(error)
            ? "Cinema unavailable; SVG only"
            : error instanceof Error
              ? error.message
              : "Segment failed";
          setStatus(request.key, { state: "error", message });
        } finally {
          inFlightRef.current.delete(request.key);
        }
      }
    },
    [client, setStatus],
  );

  const ensureKeys = useCallback(
    (keys: readonly string[], force = false): void => {
      if (plans === null) {
        return;
      }
      void ensure(requestsForKeys(plans, keys), force);
    },
    [ensure, plans],
  );

  // Health is optional: failure is a normal offline state, never a throw.
  useEffect(() => {
    let cancelled = false;
    setHealth({ state: "probing", detail: null });
    void client.health().then((outcome) => {
      if (cancelled) {
        return;
      }
      if (outcome.ok) {
        setHealth({ state: "online", detail: null });
      } else {
        setHealth({ state: "offline", detail: outcome.error.code });
        callbacksRef.current.onAnnounce?.("Cinema unavailable; SVG only.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [client, healthAttempt]);

  const firstKeys = useMemo(
    () =>
      plans === null
        ? []
        : [firstSegmentKey(plans.baseline), firstSegmentKey(plans.challenger)],
    [plans],
  );

  // After a fork, resume only once the divergence segments are prefetched so
  // both lanes start together instead of one stalling on a cold segment.
  const divergenceKeys = useMemo(() => {
    if (plans === null || divergenceSeq === null) {
      return [];
    }
    const keys: string[] = [];
    for (const plan of [plans.baseline, plans.challenger]) {
      const segment = plan.segments.find(
        (candidate) =>
          divergenceSeq >= candidate.startSeq &&
          divergenceSeq <= candidate.endSeq,
      );
      if (segment !== undefined && !keys.includes(segment.key)) {
        keys.push(segment.key);
      }
    }
    return keys;
  }, [plans, divergenceSeq]);

  const startReady = [...firstKeys, ...divergenceKeys].every(
    (key) => key === null || statuses[key]?.state === "ready",
  );
  const canStart =
    plans === null
      ? true
      : health.state === "offline"
        ? true
        : health.state === "online"
          ? startReady
          : false;

  const readyKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const [key, status] of Object.entries(statuses)) {
      if (status.state === "ready") {
        keys.add(key);
      }
    }
    return keys;
  }, [statuses]);

  const uniqueKeys = useMemo(
    () => (plans === null ? [] : uniqueSegmentKeys(plans)),
    [plans],
  );
  const readyCount = uniqueKeys.filter((key) => readyKeys.has(key)).length;

  // Prefetch on plan changes and when the cursor crosses a segment boundary,
  // not on every tick of the semantic clock.
  const cursorBucket = useMemo(() => {
    if (plans === null) {
      return -1;
    }
    const segmentOf = (plan: CinemaLanePlan): number =>
      plan.segments.find(
        (segment) => cursor >= segment.startSeq && cursor <= segment.endSeq,
      )?.index ?? 0;
    return segmentOf(plans.baseline) * 1_000 + segmentOf(plans.challenger);
  }, [plans, cursor]);

  useEffect(() => {
    if (plans === null || health.state !== "online") {
      return;
    }
    const currentCursor = cursorRef.current;
    const requests = prefetchRequests(plans, {
      ...(currentCursor > 0 ? { cursorSeq: currentCursor } : {}),
      ...(divergenceSeq === null ? {} : { divergenceSeq }),
      firstVisibleSeq: currentCursor,
    });
    void ensure(requests);
  }, [plans, health.state, cursorBucket, divergenceSeq, ensure]);

  // One semantic clock for the SVG transport and both lanes.
  const manifest = plans === null ? null : masterManifest(plans);
  useEffect(() => {
    if (manifest === null) {
      return;
    }
    endNotifiedRef.current = false;
    const clock = createCinemaClock({
      manifest,
      initialSeq: cursorRef.current,
      onTick: (state) => {
        setClockState(state);
        if (state.seq !== lastClockSeqRef.current) {
          lastClockSeqRef.current = state.seq;
          callbacksRef.current.onSeek(state.seq);
        }
        if (
          state.durationMs > 0 &&
          state.timeMs >= state.durationMs &&
          !endNotifiedRef.current
        ) {
          endNotifiedRef.current = true;
          callbacksRef.current.onPlaybackEnd();
        }
      },
    });
    clockRef.current = clock;
    lastClockSeqRef.current = clock.state().seq;
    setClockState(clock.state());
    return () => {
      clock.dispose();
      clockRef.current = null;
    };
  }, [manifest]);

  // Scrubbing the SVG timeline seeks the clock; clock ticks are not re-seeks.
  useEffect(() => {
    const clock = clockRef.current;
    if (clock === null) {
      return;
    }
    if (cursor !== lastClockSeqRef.current) {
      lastClockSeqRef.current = cursor;
      clock.seekSeq(cursor);
      const next = clock.state();
      lastClockSeqRef.current = next.seq;
      setClockState(next);
    }
  }, [cursor, manifest]);

  useEffect(() => {
    const clock = clockRef.current;
    if (clock === null) {
      return;
    }
    if (playing && canStart) {
      clock.play();
    } else {
      clock.pause();
    }
  }, [playing, canStart, manifest]);

  useEffect(() => {
    clockRef.current?.setSpeed(speed);
  }, [speed, manifest]);

  // Both lanes start only once their first segments are ready.
  useEffect(() => {
    if (playing && canStart && !reducedMotion) {
      if (!startedRef.current) {
        startedRef.current = true;
        setStartToken((token) => token + 1);
      }
    } else if (!playing) {
      startedRef.current = false;
    }
  }, [playing, canStart, reducedMotion]);

  const announcedDivergenceRef = useRef<number | null>(null);
  useEffect(() => {
    if (divergenceSeq === null) {
      announcedDivergenceRef.current = null;
      return;
    }
    if (announcedDivergenceRef.current === divergenceSeq) {
      return;
    }
    announcedDivergenceRef.current = divergenceSeq;
    callbacksRef.current.onAnnounce?.(
      `Cinema: divergence at step ${String(divergenceSeq + 1)}.`,
    );
  }, [divergenceSeq]);

  const runExport = useCallback(
    async (side: CinemaExportSide): Promise<void> => {
      if (plans === null) {
        return;
      }
      try {
        const request: CinemaExportRequest = exportRequestFor(side, plans);
        setExportState({
          side,
          status: "requesting",
          progress: 0.1,
          message: "Requesting export",
        });
        const { jobId } = await client.requestExport(request);
        setExportState({
          side,
          status: "rendering",
          progress: 0.4,
          message: "Rendering export",
        });
        const job = await client.pollJob(jobId);
        if (job.status !== "ready") {
          throw new Error(job.error ?? `Export job ${job.status}`);
        }
        setExportState({
          side,
          status: "downloading",
          progress: 0.85,
          message: "Downloading export",
        });
        const response = await fetch(exportDownloadUrl(client.baseUrl, jobId));
        if (!response.ok) {
          throw new Error(
            `Export download returned ${String(response.status)}`,
          );
        }
        const blob = await response.blob();
        const filename = exportFilename(side);
        downloadExport(blob, filename);
        setExportState({
          side,
          status: "done",
          progress: 1,
          message: `Downloaded ${filename}`,
        });
        callbacksRef.current.onAnnounce?.(`Export ready: ${filename}.`);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Export failed";
        setExportState({ side, status: "error", progress: 0, message });
        callbacksRef.current.onAnnounce?.(`Export failed: ${message}.`);
      }
    },
    [client, plans],
  );

  const gates = useMemo<Record<CinemaExportSide, CinemaExportGate> | null>(() => {
    if (plans === null) {
      return null;
    }
    const serviceOk = health.state === "online";
    return {
      baseline: exportGate("baseline", plans, readyKeys, serviceOk),
      challenger: exportGate("challenger", plans, readyKeys, serviceOk),
      "side-by-side": exportGate("side-by-side", plans, readyKeys, serviceOk),
    };
  }, [plans, readyKeys, health.state]);

  const exporting = exportState !== null &&
    (exportState.status === "requesting" ||
      exportState.status === "rendering" ||
      exportState.status === "downloading");
  const hasError = Object.values(statuses).some(
    (status) => status.state === "error",
  );
  const statusText = cinemaStatusText(health.state, readyCount, uniqueKeys.length);
  const statusTone =
    health.state === "offline"
      ? "muted"
      : hasError
        ? "danger"
        : uniqueKeys.length > 0 && readyCount === uniqueKeys.length
          ? "success"
          : "neutral";

  return (
    <section
      className="cinema-pane"
      aria-label="Cinema video"
      data-testid="cinema-pane"
      data-health={health.state}
    >
      <header className="cinema-head">
        <span className="pane-title">Cinema</span>
        <span
          className="cinema-status"
          data-tone={statusTone}
          role="status"
          aria-live="polite"
          data-testid="cinema-status"
        >
          {statusText}
        </span>
        {health.state === "offline" ? (
          <Button
            variant="quiet"
            onClick={() => setHealthAttempt((attempt) => attempt + 1)}
            ariaLabel="Retry the Cinema service"
          >
            <RefreshCw size={14} strokeWidth={1.5} aria-hidden />
            Retry
          </Button>
        ) : null}
      </header>

      {!result.ok ? (
        <p className="cinema-error" role="alert" data-testid="cinema-error">
          {result.message}
        </p>
      ) : null}

      {divergenceSeq === null ? null : (
        <div
          className="cinema-divergence"
          data-testid="cinema-divergence"
          role="status"
        >
          <span className="cinema-divergence-mark" aria-hidden />
          Divergence at step {String(divergenceSeq + 1)}. Prefix reused; suffix
          re-renders.
        </div>
      )}

      {plans === null ? null : (
        <>
          <div className="cinema-rails">
            <CinemaRail
              plan={plans.baseline}
              timeMs={clockState.timeMs}
              playing={playing}
              speed={speed}
              reducedMotion={reducedMotion}
              canStart={canStart}
              startToken={startToken}
              service={health.state}
              statuses={statuses}
              onEnsureKeys={ensureKeys}
            />
            <CinemaRail
              plan={plans.challenger}
              timeMs={clockState.timeMs}
              playing={playing}
              speed={speed}
              reducedMotion={reducedMotion}
              canStart={canStart}
              startToken={startToken}
              service={health.state}
              statuses={statuses}
              onEnsureKeys={ensureKeys}
            />
          </div>

          <CinemaChapters
            plans={plans}
            timeMs={clockState.timeMs}
            divergenceSeq={divergenceSeq}
          />
        </>
      )}

      <div className="cinema-export" data-testid="cinema-export">
        {EXPORT_SIDES.map((side) => {
          const gate = gates?.[side];
          const disabled =
            gate === undefined || !gate.enabled || exporting || plans === null;
          const reason =
            gate?.reason ??
            (plans === null ? "Cinema could not start." : undefined);
          return (
            <Button
              key={side}
              variant={side === "side-by-side" ? "primary" : "default"}
              disabled={disabled}
              testId={`cinema-export-${side}`}
              onClick={() => {
                void runExport(side);
              }}
              ariaLabel={
                reason === undefined
                  ? `Export ${exportSideLabel(side)} video`
                  : `Export ${exportSideLabel(side)} video: ${reason}`
              }
            >
              <Download size={14} strokeWidth={1.5} aria-hidden />
              {exportSideLabel(side)}
            </Button>
          );
        })}
      </div>

      <div
        className="cinema-export-status"
        data-tone={exportState?.status === "error" ? "danger" : "neutral"}
        aria-live="polite"
        data-testid="cinema-export-status"
      >
        {exportState === null ? (
          <span className="cinema-footnote">
            Video is a presenter; the SVG trace stays authoritative.
          </span>
        ) : (
          <span className="cinema-export-progress">
            {exportState.status === "error" ? null : (
              <progress
                className="cinema-progress"
                max={1}
                value={exportState.progress}
              />
            )}
            <span>{exportState.message}</span>
          </span>
        )}
      </div>
    </section>
  );
}

type CinemaRailProps = {
  readonly plan: CinemaLanePlan;
  readonly timeMs: number;
  readonly playing: boolean;
  readonly speed: CinemaSpeed;
  readonly reducedMotion: boolean;
  readonly canStart: boolean;
  readonly startToken: number;
  readonly service: CinemaServiceState;
  readonly statuses: Record<string, SegmentStatus>;
  readonly onEnsureKeys: (keys: readonly string[], force?: boolean) => void;
};

function CinemaRail(props: CinemaRailProps): ReactElement {
  const {
    plan,
    timeMs,
    playing,
    speed,
    reducedMotion,
    canStart,
    startToken,
    service,
    statuses,
    onEnsureKeys,
  } = props;
  const laneLabel = LANE_NAMES[plan.lane];

  const active = laneSegmentAtTime(plan, timeMs);
  const activeKey = active === null ? null : active.ref.key;
  const next =
    active === null ? null : nextSegmentRef(plan, active.index);
  const nextKey = next === null ? null : next.key;
  const activeStatus = activeKey === null ? undefined : statuses[activeKey];
  const ready = activeStatus?.state === "ready";

  const refByKey = useMemo(() => {
    const map = new Map<string, { url: string; posterUrl?: string }>();
    for (const segment of plan.manifest.segments) {
      map.set(segment.key, {
        url: segment.url,
        ...(segment.posterUrl === undefined
          ? {}
          : { posterUrl: segment.posterUrl }),
      });
    }
    return map;
  }, [plan.manifest.segments]);

  useEffect(() => {
    if (activeKey === null || service !== "online") {
      return;
    }
    const keys = [activeKey];
    if (nextKey !== null) {
      keys.push(nextKey);
    }
    onEnsureKeys(keys);
  }, [activeKey, nextKey, onEnsureKeys, service]);

  const videoRefs = useRef<Array<HTMLVideoElement | null>>([null, null]);
  const [slots, setSlots] = useState<[string | null, string | null]>([null, null]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [presented, setPresented] = useState<[boolean, boolean]>([false, false]);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const activeSlotRef = useRef(activeSlot);
  activeSlotRef.current = activeSlot;

  useEffect(() => {
    if (activeKey === null) {
      return;
    }
    const previous = slotsRef.current;
    const nextSlots: [string | null, string | null] = [
      previous[0],
      previous[1],
    ];
    let active = activeSlotRef.current;
    const changed: number[] = [];
    if (previous[active] !== activeKey) {
      const other = active === 0 ? 1 : 0;
      if (previous[other] === activeKey) {
        active = other;
      } else {
        nextSlots[active] = activeKey;
        changed.push(active);
      }
    }
    const other = active === 0 ? 1 : 0;
    if (nextKey !== null && nextSlots[other] !== nextKey) {
      nextSlots[other] = nextKey;
      changed.push(other);
    }
    const slotsChanged =
      nextSlots[0] !== previous[0] || nextSlots[1] !== previous[1];
    if (slotsChanged) {
      slotsRef.current = nextSlots;
      setSlots(nextSlots);
    }
    if (active !== activeSlotRef.current) {
      activeSlotRef.current = active;
      setActiveSlot(active);
    }
    if (changed.length > 0) {
      setPresented((current) => {
        const updated: [boolean, boolean] = [current[0], current[1]];
        for (const slot of changed) {
          updated[slot] = false;
        }
        return updated;
      });
    }
  }, [activeKey, nextKey]);

  const markPresented = useCallback((slot: number): void => {
    setPresented((current) => {
      if (current[slot]) {
        return current;
      }
      const updated: [boolean, boolean] = [current[0], current[1]];
      updated[slot] = true;
      return updated;
    });
  }, []);

  // A reused slot can already have decoded data, so `loadeddata`/`canplay` may
  // never fire again. Reconcile against the element's readyState so a cached
  // challenger/fork slot does not stay visually "loading" forever.
  useEffect(() => {
    for (const slot of [0, 1] as const) {
      const video = videoRefs.current[slot];
      if (video !== null && video !== undefined && video.currentSrc !== "" && video.readyState >= 2) {
        markPresented(slot);
      }
    }
  }, [slots, activeSlot, markPresented]);

  // Confirm pixels with a frame callback before revealing a swapped slot.
  useEffect(() => {
    const video = videoRefs.current[activeSlot] ?? null;
    if (video === null || !ready) {
      return;
    }
    const framed = frameVideo(video);
    if (typeof framed.requestVideoFrameCallback !== "function") {
      return;
    }
    const slot = activeSlot;
    const handle = framed.requestVideoFrameCallback(() => {
      markPresented(slot);
    });
    return () => {
      framed.cancelVideoFrameCallback?.(handle);
    };
  }, [activeSlot, slots, ready, markPresented]);

  // The semantic clock is master: keep the active MP4 within 100 ms of it.
  useEffect(() => {
    const video = videoRefs.current[activeSlot] ?? null;
    if (video === null || !ready || active === null) {
      return;
    }
    const target = active.localMs / 1_000;
    video.playbackRate = speed;
    if (Math.abs(video.currentTime - target) > CINEMA_DRIFT_RESYNC_MS / 1_000) {
      try {
        video.currentTime = target;
      } catch {
        // Metadata is not ready yet; the next tick retries.
      }
    }
    const shouldPlay =
      playing &&
      canStart &&
      startToken > 0 &&
      !reducedMotion &&
      !active.finished &&
      ready;
    if (shouldPlay) {
      if (video.paused) {
        void video.play().catch(() => undefined);
      }
    } else if (!video.paused) {
      video.pause();
    }
  }, [
    active,
    activeSlot,
    canStart,
    playing,
    ready,
    reducedMotion,
    slots,
    speed,
    startToken,
  ]);

  const captionUrl = useVttUrl(
    active === null ? "" : buildSegmentVtt(active.segment),
  );

  let overlay: string | null = null;
  if (service === "offline") {
    overlay = "Cinema unavailable; SVG only";
  } else if (service === "probing") {
    overlay = "Checking Cinema service";
  } else if (activeStatus?.state === "error") {
    overlay = activeStatus.message ?? "Segment failed";
  } else if (activeStatus?.state === "queued") {
    overlay = "Queued for render";
  } else if (activeStatus?.state === "rendering") {
    overlay = "Rendering segment";
  } else if (ready && !presented[activeSlot]) {
    overlay = "Loading video";
  }
  const holdingLastFrame = active?.finished === true;
  if (holdingLastFrame && overlay === null) {
    overlay = "Last frame held";
  }

  const railState =
    service === "offline"
      ? "offline"
      : service === "probing"
        ? "probing"
        : activeStatus?.state === "error"
          ? "error"
          : activeStatus?.state === "queued"
            ? "queued"
            : activeStatus?.state === "rendering"
              ? "rendering"
              : overlay !== null && !holdingLastFrame
                ? "loading"
                : "ready";

  const slotUrl = (key: string | null): string | undefined => {
    if (key === null) {
      return undefined;
    }
    const status = statuses[key];
    if (status?.state !== "ready") {
      return undefined;
    }
    return refByKey.get(key)?.url;
  };
  const slotPoster = (key: string | null): string | undefined => {
    if (key === null) {
      return undefined;
    }
    return refByKey.get(key)?.posterUrl;
  };

  return (
    <section
      className="cinema-rail"
      data-lane={plan.lane}
      data-state={railState}
      aria-label={`${laneLabel} video`}
      data-testid={`cinema-rail-${plan.lane}`}
    >
      <div className="cinema-rail-head">
        <span className="cinema-rail-title">{laneLabel}</span>
        <span className="cinema-rail-label run-meta" title={plan.title}>
          {plan.title}
        </span>
      </div>
      <div className="cinema-video-wrap">
        {[0, 1].map((slot) => {
          const key = slots[slot] ?? null;
          const url = slotUrl(key);
          const isActive = slot === activeSlot && url !== undefined;
          return (
            <video
              key={`slot-${String(slot)}`}
              ref={(element) => {
                videoRefs.current[slot] = element;
              }}
              className="cinema-video"
              data-slot={slot}
              data-active={isActive ? "true" : "false"}
              aria-hidden={isActive ? undefined : true}
              src={url}
              poster={slotPoster(key)}
              muted
              playsInline
              preload="auto"
              onLoadedData={() => markPresented(slot)}
              onCanPlay={() => markPresented(slot)}
            >
              {isActive && captionUrl !== undefined ? (
                <track
                  kind="captions"
                  src={captionUrl}
                  default
                  label={`${laneLabel} narration`}
                />
              ) : null}
            </video>
          );
        })}
        {overlay === null ? null : (
          <div className="cinema-overlay" role="status" aria-live="polite">
            <span>{overlay}</span>
            {activeStatus?.state === "queued" ||
            activeStatus?.state === "rendering" ||
            (ready && !presented[activeSlot]) ? (
              <progress className="cinema-progress" aria-label={overlay} />
            ) : null}
            {activeStatus?.state === "error" && activeKey !== null ? (
              <Button
                variant="quiet"
                onClick={() => onEnsureKeys([activeKey], true)}
              >
                <RefreshCw size={14} strokeWidth={1.5} aria-hidden />
                Retry
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

type CinemaChaptersProps = {
  readonly plans: CinemaPlans;
  readonly timeMs: number;
  readonly divergenceSeq: number | null;
};

function CinemaChapters(props: CinemaChaptersProps): ReactElement {
  const { plans, timeMs, divergenceSeq } = props;
  const duration = masterManifest(plans).durationMs;
  const pct = (ms: number): number =>
    duration <= 0 ? 0 : Math.min(100, Math.max(0, (ms / duration) * 100));
  const cursorPct = pct(timeMs);
  const divergencePct =
    divergenceSeq === null
      ? null
      : pct(timeAtSeqForPlan(plans.challenger, divergenceSeq));
  const chapterPoints = plans.challenger.manifest.segments.map((segment) => ({
    key: segment.key,
    startSeq: segment.startSeq,
    pct: pct(segment.startMs),
  }));

  return (
    <div
      className="cinema-chapters"
      data-testid="cinema-chapters"
      role="img"
      aria-label={
        divergenceSeq === null
          ? "Cinema chapters"
          : `Cinema chapters, divergence at step ${String(divergenceSeq + 1)}`
      }
    >
      {chapterPoints.map((chapter) =>
        chapter.startSeq === 0 ? null : (
          <span
            key={chapter.key}
            className="cinema-chapter-tick"
            style={{ left: `${chapter.pct}%` }}
            aria-hidden
          />
        ),
      )}
      {divergencePct === null ? null : (
        <span
          className="cinema-chapter-divergence"
          data-testid="cinema-chapter-divergence"
          style={{ left: `${divergencePct}%` }}
          title={`Divergence at step ${String((divergenceSeq ?? 0) + 1)}`}
        />
      )}
      <span
        className="cinema-chapter-cursor"
        style={{ left: `${cursorPct}%` }}
        aria-hidden
      />
    </div>
  );
}
