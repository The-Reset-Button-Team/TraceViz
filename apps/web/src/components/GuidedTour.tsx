import { useState } from "react";
import { cn } from "../lib/cn";

const STORAGE_KEY = "traceviz-ui-tour-dismissed";

const TOUR_STEPS = [
  {
    title: "1. Pseudocode",
    body: "Follows the active line of the verified trace. Hover a line in Watch mode to jump to its first step.",
  },
  {
    title: "2. Replay Canvas",
    body: "Every frame is rendered from replayStates. Use Space to play/pause and Arrow keys to step.",
  },
  {
    title: "3. State Inspector",
    body: "Compare Before, After, and Changed fields for the current step.",
  },
  {
    title: "4. Events Strip",
    body: "Click any event chip to inspect its deterministic Why / Why-not explanation.",
  },
  {
    title: "5. Speed & Shortcuts",
    body: "Adjust playback speed (0.5x–4x) or press ? anytime for the keyboard shortcut sheet.",
  },
] as const;

export function GuidedTour(): JSX.Element | null {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [step, setStep] = useState(0);

  if (dismissed) {
    return null;
  }

  const current = TOUR_STEPS[step] ?? TOUR_STEPS[0];

  const dismissForever = (): void => {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setDismissed(true);
  };

  return (
    <aside
      aria-label="Guided tour"
      className={cn(
        "fixed bottom-4 right-4 z-30 w-72 rounded-[var(--radius-plate)] border border-line bg-paper p-3 text-xs text-ink shadow-[var(--shadow-plate)]",
      )}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-semibold text-vermilion">{current.title}</span>
        <span className="font-mono text-[10px] text-muted">
          {String(step + 1)}/{String(TOUR_STEPS.length)}
        </span>
      </div>
      <p className="text-muted">{current.body}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={dismissForever}
          className="text-[11px] text-muted underline hover:text-ink"
        >
          Don&apos;t show again
        </button>
        <div className="flex items-center gap-1">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="rounded-[var(--radius-control)] border border-line px-2 py-0.5 text-[11px] hover:bg-paper-raised"
            >
              Back
            </button>
          ) : null}
          {step < TOUR_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() =>
                setStep((s) => Math.min(TOUR_STEPS.length - 1, s + 1))
              }
              className="rounded-[var(--radius-control)] border border-ink bg-ink px-2 py-0.5 text-[11px] text-paper"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={dismissForever}
              className="rounded-[var(--radius-control)] border border-ink bg-ink px-2 py-0.5 text-[11px] text-paper"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
