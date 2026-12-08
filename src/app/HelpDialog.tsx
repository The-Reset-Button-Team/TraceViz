import type { ReactElement } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Kbd } from "./ui";

export type HelpDialogProps = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
};

export function HelpDialog(props: HelpDialogProps): ReactElement {
  const { open, onOpenChange } = props;
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title className="dialog-title">Workbench help</Dialog.Title>
          <Dialog.Description className="popover-subtitle">
            One screen: code, two lanes, timeline and inspector. Everything on
            the stage comes from the replay.
          </Dialog.Description>
          <Dialog.Close asChild>
            <button type="button" className="icon-button dialog-close" aria-label="Close help">
              <X size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </Dialog.Close>

          <div className="help-section">
            <h3>Shortcuts</h3>
            <div className="shortcut-list">
              <span className="shortcut-keys">
                <Kbd>Space</Kbd>
              </span>
              <span>Play or pause the timeline.</span>
              <span className="shortcut-keys">
                <Kbd>←</Kbd>
                <Kbd>→</Kbd>
              </span>
              <span>Step backward or forward.</span>
              <span className="shortcut-keys">
                <Kbd>F</Kbd>
              </span>
              <span>Fork at the current step.</span>
              <span className="shortcut-keys">
                <Kbd>Ctrl/Cmd</Kbd>
                <Kbd>Enter</Kbd>
              </span>
              <span>Run the edited TraceScript as the challenger.</span>
              <span className="shortcut-keys">
                <Kbd>Esc</Kbd>
              </span>
              <span>Close a popover, sheet or dialog.</span>
            </div>
          </div>

          <div className="help-section">
            <h3>Trust labels</h3>
            <p>
              Reference means the shipped program. Passes checks means the code
              ran on fifty seeded inputs and the pack oracle accepted every run.
              Fails and Error point at the first failing step. Labels are never
              upgraded.
            </p>
          </div>

          <div className="help-section">
            <h3>What a fork changes</h3>
            <p>
              Change a value edits one input value and replays from that step.
              Flip this decision inverts one comparison or discovery result.
              The baseline stays on the reference program; only the challenger
              lane branches.
            </p>
          </div>

          <div className="help-section">
            <h3>How the proof flows</h3>
            <p>
              TraceScript runs in the interpreter and emits events. The
              validator replays those events; the pack oracle judges the result
              independently. The renderer only draws replayed states, and the
              Cinema video is built from the same scene data. The SVG stage is
              authoritative; the video never decides correctness.
            </p>
            <p>
              Adding a subject means a Topic Pack (structure, builtins, reducers,
              one oracle, programs), not a new engine. Arrays, graphs, OS
              scheduling, page replacement and B+ tree all use this path.
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
