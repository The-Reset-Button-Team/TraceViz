import { describe, expect, it } from "vitest";
import { buildManifest } from "./client";
import type { CinemaClockDrift, ClockScheduler } from "./clock";
import {
  createCinemaClock,
  manifestEventTimes,
  seqAtTime,
  timeAtSeq,
} from "./clock";
import { makeInput, makeRun } from "./fixtures";
import { buildCinemaScript } from "./script";
import { planSegments } from "./segments";

class ManualScheduler implements ClockScheduler {
  time = 0;
  private callbacks = new Map<number, (time: number) => void>();
  private nextId = 1;

  now(): number {
    return this.time;
  }

  requestFrame(callback: (time: number) => void): number {
    const id = this.nextId;
    this.nextId += 1;
    this.callbacks.set(id, callback);
    return id;
  }

  cancelFrame(handle: number): void {
    this.callbacks.delete(handle);
  }

  advance(ms: number): void {
    this.time += ms;
    const pending = [...this.callbacks.values()];
    this.callbacks.clear();
    for (const callback of pending) {
      callback(this.time);
    }
  }
}

function fixtures() {
  const run = makeRun({ compareCount: 12 });
  const script = buildCinemaScript(makeInput(run));
  const segments = planSegments(script);
  const manifest = buildManifest(script, segments, "http://render.test");
  return { manifest };
}

describe("manifest event times", () => {
  it("joins segment-relative times onto one timeline", () => {
    const { manifest } = fixtures();
    const times = manifestEventTimes(manifest);

    expect(times.length).toBeGreaterThan(0);
    expect(timeAtSeq(times, 0)).toBe(0);
    expect(timeAtSeq(times, 4)).toBe(660);
    expect(timeAtSeq(times, 12)).toBe(2_420);
    expect(seqAtTime(times, 0)).toBe(1); // the first event starts at 0
    expect(seqAtTime(times, 219)).toBe(1);
    expect(seqAtTime(times, 220)).toBe(2);
    expect(seqAtTime(times, 1_000)).toBe(5);
    expect(seqAtTime(times, -10)).toBe(0);
    expect(timeAtSeq(times, 999)).toBe(0);
  });

  it("publishes one consistent global time per seq across segments", () => {
    const { manifest } = fixtures();
    const times = manifestEventTimes(manifest);
    const seqs = times.map((entry) => entry.seq);

    expect(new Set(seqs).size).toBe(seqs.length);
    expect(timeAtSeq(times, 10)).toBe(1_980);
    expect(timeAtSeq(times, 11)).toBe(2_200);
    expect(timeAtSeq(times, 12)).toBe(2_420);
  });
});

describe("createCinemaClock", () => {
  it("maps wall time through speed and clamps to the duration", () => {
    const { manifest } = fixtures();
    const scheduler = new ManualScheduler();
    const clock = createCinemaClock({ manifest, scheduler });

    expect(clock.state()).toMatchObject({
      timeMs: 0,
      playing: false,
      speed: 1,
      durationMs: 2_640,
    });

    clock.play();
    expect(clock.state().playing).toBe(true);
    scheduler.advance(1_000);
    expect(clock.state()).toMatchObject({ timeMs: 1_000, seq: 5, playing: true });

    clock.setSpeed(2);
    expect(clock.getSpeed()).toBe(2);
    scheduler.advance(500);
    expect(clock.state().timeMs).toBe(2_000);

    scheduler.advance(5_000);
    expect(clock.state()).toMatchObject({
      timeMs: 2_640,
      playing: false,
      seq: 12,
    });
  });

  it("rejects speeds outside 0.25 / 0.5 / 1 / 1.5 / 2", () => {
    const { manifest } = fixtures();
    const scheduler = new ManualScheduler();
    const clock = createCinemaClock({ manifest, scheduler });

    clock.setSpeed(0.25);
    expect(clock.getSpeed()).toBe(0.25);
    clock.setSpeed(1.5);
    expect(clock.getSpeed()).toBe(1.5);
    expect(() => clock.setSpeed(3)).toThrow(RangeError);
    expect(() => clock.setSpeed(0)).toThrow(RangeError);
  });

  it("pauses at the semantic time and disables further ticks", () => {
    const { manifest } = fixtures();
    const scheduler = new ManualScheduler();
    const clock = createCinemaClock({ manifest, scheduler });

    clock.play();
    scheduler.advance(500);
    clock.pause();
    const paused = clock.state();
    expect(paused.playing).toBe(false);
    expect(paused.timeMs).toBe(500);

    scheduler.advance(2_000);
    expect(clock.state().timeMs).toBe(500);

    clock.toggle();
    expect(clock.state().playing).toBe(true);
    scheduler.advance(220);
    expect(clock.state().timeMs).toBe(720);
  });

  it("seeks by step and by time", () => {
    const { manifest } = fixtures();
    const scheduler = new ManualScheduler();
    const clock = createCinemaClock({ manifest, scheduler });

    clock.seekSeq(4);
    expect(clock.state().timeMs).toBe(660);
    expect(clock.state().seq).toBe(4);

    clock.seekMs(999_999);
    expect(clock.state().timeMs).toBe(2_640);
    expect(clock.state().seq).toBe(12);

    clock.seekMs(-50);
    expect(clock.state().timeMs).toBe(0);
  });

  it("resyncs only when drift exceeds the threshold", () => {
    const { manifest } = fixtures();
    const scheduler = new ManualScheduler();
    const drifts: CinemaClockDrift[] = [];
    const clock = createCinemaClock({
      manifest,
      scheduler,
      driftThresholdMs: 100,
      onDrift: (drift) => drifts.push(drift),
    });

    clock.seekMs(1_000);
    const small = clock.syncTo(1_050);
    expect(small).toEqual({ driftMs: 50, resynced: false });
    expect(clock.state().timeMs).toBe(1_000);

    const large = clock.syncTo(1_300);
    expect(large).toEqual({ driftMs: 300, resynced: true });
    expect(clock.state().timeMs).toBe(1_300);

    expect(drifts.map((drift) => drift.resynced)).toEqual([false, true]);
  });
});
