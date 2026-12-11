import { t } from "../i18n/en";
import { useLabStore, type Mode } from "../store/useLabStore";
import { AnimatedTabs, type AnimatedTabItem } from "./ui/animated-tabs";

const modes: ReadonlyArray<AnimatedTabItem<Mode>> = [
  { id: "watch", label: t.watch, hint: "1", description: t.modeDescWatch },
  { id: "predict", label: t.predict, hint: "2", description: t.modeDescPredict },
  {
    id: "simulate",
    label: t.simulate,
    hint: "3",
    description: t.modeDescSimulate,
  },
  {
    id: "bug-hunt",
    label: t.bugHunt,
    hint: "4",
    description: t.modeDescBugHunt,
  },
];

export function ModeSwitch(): JSX.Element {
  const mode = useLabStore((state) => state.mode);
  const setMode = useLabStore((state) => state.setMode);
  const activeMode = modes.find((m) => m.id === mode);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <AnimatedTabs
        items={modes}
        activeId={mode}
        onSelect={setMode}
        layoutId="mode-switch-pill"
        ariaLabel="Modes"
      />
      {activeMode?.description ? (
        <span className="hidden text-xs text-muted xl:inline">
          {activeMode.description}
        </span>
      ) : null}
    </div>
  );
}
