import type { ReactElement } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

/**
 * Plain-language account of what TraceViz does differently and which gap each
 * claim addresses. The claims are the ones in docs/research/novelty-and-gaps.md;
 * this dialog is presentation, never evidence.
 */

export type WhyDialogProps = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
};

type Claim = {
  readonly title: string;
  readonly detail: string;
  readonly gap: string;
};

const CLAIMS: readonly Claim[] = [
  {
    title: "Fork the run, not just the video.",
    detail:
      "Pick any step and change a value or a decision. The challenger branch keeps the real prefix and diverges where the edit takes effect.",
    gap: "Gap G2 — watching is passive",
  },
  {
    title: "Every branch is judged by an independent oracle.",
    detail:
      "The interpreter produces the trace; a separate oracle checks the result. The UI never repairs a trace to make it pass.",
    gap: "Gap G6 — no honest proof signal",
  },
  {
    title: "The label says exactly what was checked.",
    detail:
      "Reference, passes on a stated number of inputs, fails at a step, error, or stopped at the limit. A label is never upgraded.",
    gap: "Gap G6 / N3 — trust labels",
  },
  {
    title: "Break the code and see the first split.",
    detail:
      "Edit TraceScript and the challenger is compared with the reference lane. The first divergent step is marked, not hand-waved.",
    gap: "Gap G7 / N2 — one-subject tools",
  },
  {
    title: "Cinema is downstream of the proof.",
    detail:
      "The video is built from the same replayed scenes and recipes as the SVG stage. A fork reuses the cached prefix and renders only the new suffix.",
    gap: "Gap G1 / N6 — generated-animation errors",
  },
  {
    title: "Concurrency is a schedule you can fork.",
    detail:
      "Interleave two transactions, remove a lock, or flip a decision. The conflict graph and an independent serializability oracle tell you whether the result is still explainable by a serial order.",
    gap: "Gap G9 / N8 — concurrency is static",
  },
  {
    title: "Complex systems are packs, not bespoke visualisers.",
    detail:
      "A new subject supplies structure, builtins, reducers, programs and one oracle. DBMS and OS topics use the same engine as arrays and graphs.",
    gap: "Gap G7 / N5, N7 — new topic, new engine",
  },
];

export function WhyDialog(props: WhyDialogProps): ReactElement {
  const { open, onOpenChange } = props;
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content why-dialog">
          <Dialog.Title className="dialog-title">
            Why TraceViz is different
          </Dialog.Title>
          <Dialog.Description className="why-intro">
            Most visualisers replay one fixed trace. TraceViz makes the run
            itself editable and keeps independent proof beside every branch.
          </Dialog.Description>
          <Dialog.Close asChild>
            <button
              type="button"
              className="icon-button dialog-close"
              aria-label="Close why panel"
            >
              <X size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </Dialog.Close>

          <div className="why-list">
            {CLAIMS.map((claim, index) => (
              <article className="why-item" key={claim.title}>
                <span className="why-index" aria-hidden>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="why-claim">{claim.title}</h3>
                  <p className="why-detail">{claim.detail}</p>
                  <span className="why-gap">{claim.gap}</span>
                </div>
              </article>
            ))}
          </div>

          <p className="why-evidence">
            Claims and their closest prior work are recorded in{" "}
            <code>docs/research/novelty-and-gaps.md</code>. These are claims to
            test, not results.
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
