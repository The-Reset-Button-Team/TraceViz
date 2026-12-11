import { t } from "../i18n/en";
import { AnimatedModal } from "./ui/animated-modal";

type ShortcutModalProps = {
  open: boolean;
  onClose: () => void;
};

const shortcuts = [
  { key: "Space", action: "Play / Pause (Watch mode)" },
  { key: "← / →", action: "Previous / Next step" },
  { key: "Home / End", action: "Jump to start / end" },
  { key: "1 – 4", action: "Switch Watch / Predict / Simulate / Bug-Hunt" },
  { key: "?", action: "Open / close this shortcut sheet" },
] as const;

export function ShortcutModal({ open, onClose }: ShortcutModalProps): JSX.Element {
  return (
    <AnimatedModal open={open} onClose={onClose} title={t.keyboardShortcuts}>
      <ul className="divide-y divide-line text-xs">
        {shortcuts.map((item) => (
          <li key={item.key} className="flex items-center justify-between py-2">
            <span className="text-ink">{item.action}</span>
            <kbd className="rounded-[var(--radius-control)] border border-line bg-paper-raised px-2 py-0.5 font-mono text-[11px] text-ink">
              {item.key}
            </kbd>
          </li>
        ))}
      </ul>
    </AnimatedModal>
  );
}
