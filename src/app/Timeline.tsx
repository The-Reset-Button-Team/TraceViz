import { useRef } from "react";
import type {
  PointerEvent as ReactPointerEvent,
  ReactElement,
  ReactNode,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { DivergenceMark } from "../render/lanes/DivergenceMark";
import { Label } from "../render/primitives/Label";
import { COLORS } from "../render/tokens";
import type { CinemaSpeed } from "../cinema";
import { useElementWidth } from "./hooks";
import { Button, IconButton } from "./ui";

export type TimelineProps = {
  /** State index: 0 is before the first event. */
  readonly cursor: number;
  readonly eventCount: number;
  readonly playing: boolean;
  readonly splitSeq: number | null;
  readonly divergenceSeq: number | null;
  readonly failureSeq: number | null;
  readonly onSeek: (cursor: number) => void;
  readonly onFork: (seq: number, ratio: number) => void;
  readonly onForkCurrent: () => void;
  readonly onTogglePlay: () => void;
  readonly onStep: (delta: number) => void;
  readonly onFirst: () => void;
  readonly onLast: () => void;
  /** One shared speed control drives the SVG transport and Cinema videos. */
  readonly speed?: CinemaSpeed | undefined;
  readonly speeds?: readonly CinemaSpeed[] | undefined;
  readonly onSpeedChange?: ((speed: CinemaSpeed) => void) | undefined;
  /** Visual transition length multiplier (independent of step pacing). */
  readonly motion?: number | undefined;
  readonly motions?: readonly number[] | undefined;
  readonly onMotionChange?: ((motion: number) => void) | undefined;
  /** Popover anchors render inside the timeline canvas. */
  readonly children?: ReactNode | undefined;
};

const HEIGHT = 84;
const SHARED_Y = 30;
const CHALLENGER_Y = 62;
const PAD = 8;

export function Timeline(props: TimelineProps): ReactElement {
  const {
    cursor,
    eventCount,
    playing,
    splitSeq,
    divergenceSeq,
    failureSeq,
    onSeek,
    onFork,
    onForkCurrent,
    onTogglePlay,
    onStep,
    onFirst,
    onLast,
    speed,
    speeds,
    onSpeedChange,
    motion,
    motions,
    onMotionChange,
    children,
  } = props;
  const dragging = useRef(false);
  const moved = useRef(false);
  const startX = useRef(0);
  const [canvas, measuredWidth] = useElementWidth();

  const safeWidth = Math.max(measuredWidth, 240);
  const count = Math.max(eventCount, 0);
  const inner = Math.max(safeWidth - PAD * 2, 1);
  const position = (ratio: number): number =>
    PAD + Math.min(1, Math.max(0, ratio)) * inner;
  const cursorPos = position(count === 0 ? 0 : cursor / count);

  const seqAt = (clientX: number): { seq: number; ratio: number } => {
    const element = canvas.current;
    if (element === null || count === 0) {
      return { seq: 0, ratio: 0 };
    }
    const rect = element.getBoundingClientRect();
    const actualInner = Math.max(rect.width - PAD * 2, 1);
    const ratio = Math.min(
      1,
      Math.max(0, (clientX - rect.left - PAD) / actualInner),
    );
    return { seq: Math.round(ratio * count), ratio };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    dragging.current = true;
    moved.current = false;
    startX.current = event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
    const next = seqAt(event.clientX);
    onSeek(next.seq);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) {
      return;
    }
    if (Math.abs(event.clientX - startX.current) > 3) {
      moved.current = true;
    }
    onSeek(seqAt(event.clientX).seq);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) {
      return;
    }
    dragging.current = false;
    const next = seqAt(event.clientX);
    onSeek(next.seq);
    if (!moved.current && next.seq > 0) {
      onFork(next.seq - 1, next.ratio);
    }
  };

  const ticks: ReactElement[] = [];
  const tickStep = Math.max(1, Math.ceil(count / 140));
  for (let index = 0; index < count; index += tickStep) {
    const x = position((index + 1) / count);
    const complete = index + 1 <= cursor;
    ticks.push(
      <line
        key={`tick-${index}`}
        x1={x}
        y1={SHARED_Y - 3}
        x2={x}
        y2={SHARED_Y + 3}
        stroke={complete ? COLORS.textMuted : COLORS.border}
        strokeWidth={1}
      />,
    );
  }

  const splitX =
    splitSeq === null || count === 0 ? null : position(splitSeq / count);
  const diagonalEnd =
    splitX === null ? null : Math.min(PAD + inner, splitX + 18);
  const failureX =
    failureSeq === null || count === 0
      ? null
      : position(failureSeq / count);

  return (
    <section className="timeline-panel" aria-label="Timeline and transport">
      <div className="timeline-head">
        <span className="timeline-title">Timeline</span>
        <span className="step-count">
          {count === 0 ? "No events" : `Step ${String(cursor)} of ${String(count)}`}
        </span>
      </div>

      <div
        className="timeline-canvas"
        ref={canvas}
        role="slider"
        tabIndex={0}
        aria-label="Trace timeline"
        aria-valuemin={0}
        aria-valuemax={count}
        aria-valuenow={cursor}
        aria-valuetext={`Step ${String(cursor)} of ${String(count)}`}
        data-testid="timeline"
        data-cursor={cursor}
        data-split={splitSeq === null ? "false" : String(splitSeq)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          dragging.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key === "Home") {
            event.preventDefault();
            onFirst();
          } else if (event.key === "End") {
            event.preventDefault();
            onLast();
          }
        }}
      >
        <svg
          width={safeWidth}
          height={HEIGHT}
          viewBox={`0 0 ${safeWidth} ${HEIGHT}`}
          aria-hidden
        >
          <line
            x1={PAD}
            y1={SHARED_Y}
            x2={safeWidth - PAD}
            y2={SHARED_Y}
            stroke={COLORS.textMuted}
            strokeWidth={1}
          />
          {ticks}

          {splitX === null || diagonalEnd === null ? (
            <Label
              id="timeline-one-run"
              x={PAD}
              y={SHARED_Y - 14}
              text="one run"
              anchor="start"
              mono
              fontSize={12}
            />
          ) : (
            <>
              <line
                x1={splitX}
                y1={SHARED_Y}
                x2={splitX}
                y2={CHALLENGER_Y}
                stroke={COLORS.accent}
                strokeWidth={1}
                strokeDasharray="2 3"
              />
              <path
                className="split-rail"
                d={`M ${splitX} ${SHARED_Y} L ${diagonalEnd} ${CHALLENGER_Y} L ${
                  safeWidth - PAD
                } ${CHALLENGER_Y}`}
                fill="none"
                stroke={COLORS.accent}
                strokeWidth={1}
                strokeDasharray="4 4"
              />
              <Label
                id="timeline-split-label"
                x={Math.min(splitX + 6, safeWidth - PAD)}
                y={CHALLENGER_Y + 14}
                text={`split at step ${String((splitSeq ?? 0) + 1)}`}
                anchor="start"
                tone="accent"
                mono
                fontSize={12}
              />
            </>
          )}

          {divergenceSeq !== null ? (
            <DivergenceMark
              divergenceSeq={divergenceSeq}
              eventCount={count}
              width={safeWidth}
              height={HEIGHT}
              label={`diverges at step ${String(divergenceSeq + 1)}`}
            />
          ) : null}

          {failureX === null ? null : (
            <>
              <line
                x1={failureX}
                y1={SHARED_Y - 14}
                x2={failureX}
                y2={splitX === null ? SHARED_Y + 14 : CHALLENGER_Y + 14}
                stroke={COLORS.danger}
                strokeWidth={1}
              />
            </>
          )}

          <line
            x1={cursorPos}
            y1={SHARED_Y - 10}
            x2={cursorPos}
            y2={splitX === null ? SHARED_Y + 10 : CHALLENGER_Y + 10}
            stroke={COLORS.accent}
            strokeWidth={1.5}
          />
          <circle
            cx={cursorPos}
            cy={SHARED_Y}
            r={4}
            fill={COLORS.surface}
            stroke={COLORS.accent}
            strokeWidth={1.5}
          />
        </svg>
        {children}
      </div>

      <div className="timeline-foot">
        <div className="transport">
          <IconButton label="First step" onClick={onFirst} disabled={cursor <= 0}>
            <SkipBack size={16} strokeWidth={1.5} aria-hidden />
          </IconButton>
          <IconButton
            label="Previous step"
            onClick={() => onStep(-1)}
            disabled={cursor <= 0}
          >
            <ChevronLeft size={16} strokeWidth={1.5} aria-hidden />
          </IconButton>
          <IconButton
            label={playing ? "Pause" : "Play"}
            onClick={onTogglePlay}
            disabled={count === 0}
            pressed={playing}
          >
            {playing ? (
              <Pause size={16} strokeWidth={1.5} aria-hidden />
            ) : (
              <Play size={16} strokeWidth={1.5} aria-hidden />
            )}
          </IconButton>
          <IconButton
            label="Next step"
            onClick={() => onStep(1)}
            disabled={cursor >= count}
          >
            <ChevronRight size={16} strokeWidth={1.5} aria-hidden />
          </IconButton>
          <IconButton label="Last step" onClick={onLast} disabled={cursor >= count}>
            <SkipForward size={16} strokeWidth={1.5} aria-hidden />
          </IconButton>
        </div>

        {speeds === undefined || onSpeedChange === undefined ? null : (
          <label className="speed-control">
            <span className="speed-label">Speed</span>
            <select
              className="control speed-select"
              value={speed ?? 1}
              onChange={(event) => {
                const next = Number(event.target.value);
                const match = speeds.find((candidate) => candidate === next);
                if (match !== undefined) {
                  onSpeedChange(match);
                }
              }}
              data-testid="speed-control"
              aria-label="Playback speed"
            >
              {speeds.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {candidate}x
                </option>
              ))}
            </select>
          </label>
        )}

        {motions === undefined || onMotionChange === undefined ? null : (
          <label className="speed-control">
            <span className="speed-label">Motion</span>
            <select
              className="control speed-select"
              value={motion ?? 1}
              onChange={(event) => {
                const next = Number(event.target.value);
                const match = motions.find((candidate) => candidate === next);
                if (match !== undefined) {
                  onMotionChange(match);
                }
              }}
              data-testid="motion-control"
              aria-label="Animation motion speed"
            >
              {motions.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {candidate}x
                </option>
              ))}
            </select>
          </label>
        )}

        <Button onClick={onForkCurrent} disabled={cursor <= 0}>
          <GitBranch size={14} strokeWidth={1.5} aria-hidden />
          Fork here
        </Button>

        <span className="timeline-hint">
          Click a step to fork. Space plays, arrows step.
        </span>
      </div>
    </section>
  );
}
