import { t } from "../i18n/en";
import { useLabStore, type Mode } from "../store/useLabStore";

const modes: ReadonlyArray<{ id: Mode; label: string }> = [
  { id: "watch", label: t.watch },
  { id: "predict", label: t.predict },
  { id: "simulate", label: t.simulate },
  { id: "bug-hunt", label: t.bugHunt },
];

export function ModeSwitch(): JSX.Element {
  const mode = useLabStore((state) => state.mode);
  const setMode = useLabStore((state) => state.setMode);

  return (
    <nav aria-label="Modes" className="flex flex-wrap items-center gap-1">
      {modes.map((item) => {
        const active = item.id === mode;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => setMode(item.id)}
            className={`border px-3 py-1 text-xs ${
              active
                ? "border-ink bg-ink text-paper"
                : "border-line bg-paper hover:bg-paper-raised"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
