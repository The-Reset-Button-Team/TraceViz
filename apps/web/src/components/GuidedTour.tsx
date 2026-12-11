import { useState } from "react";
import { AnimatedModal } from "./ui/animated-modal";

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

export function GuidedTour(): JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[36px] items-center rounded-[var(--radius-control)] border border-line bg-[var(--surface-1)] px-2.5 py-1 text-xs font-medium text-muted hover:bg-[var(--surface-2)] hover:text-ink"
      >
        Guide
      </button>

      <AnimatedModal
        open={open}
        onClose={() => setOpen(false)}
        title="Practice lab quick guide"
      >
        <ol className="space-y-3 text-xs">
          {TOUR_STEPS.map((item) => (
            <li
              key={item.title}
              className="rounded-[var(--radius-control)] border border-line bg-[var(--surface-1)] p-2.5"
            >
              <p className="font-semibold text-vermilion">{item.title}</p>
              <p className="mt-1 text-muted">{item.body}</p>
            </li>
          ))}
        </ol>
      </AnimatedModal>
    </>
  );
}
