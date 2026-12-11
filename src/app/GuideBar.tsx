import type { ReactElement } from "react";
import { Check, Circle, Pencil, Play, Presentation, Split, X } from "lucide-react";
import { IconButton } from "./ui";

export type GuideProgress = {
  readonly run: boolean;
  readonly fork: boolean;
  readonly edit: boolean;
};

export type GuideBarProps = {
  readonly progress: GuideProgress;
  readonly onPlay: () => void;
  readonly onFork: () => void;
  readonly onEdit: () => void;
  readonly onPresent: () => void;
  readonly onDismiss: () => void;
};

export function GuideBar(props: GuideBarProps): ReactElement {
  const { progress, onPlay, onFork, onEdit, onPresent, onDismiss } = props;
  return (
    <div className="guide-bar" data-testid="guide">
      <GuideStep
        done={progress.run}
        label="Run"
        action="Play"
        onAction={onPlay}
        icon={<Play size={12} strokeWidth={1.5} aria-hidden />}
      />
      <GuideStep
        done={progress.fork}
        label="Fork at a step"
        action="Fork now"
        onAction={onFork}
        icon={<Split size={12} strokeWidth={1.5} aria-hidden />}
      />
      <GuideStep
        done={progress.edit}
        label="Edit a line"
        action="Open editor"
        onAction={onEdit}
        icon={<Pencil size={12} strokeWidth={1.5} aria-hidden />}
      />
      <div className="guide-actions">
        <button type="button" className="guide-action" onClick={onPresent}>
          <Presentation size={12} strokeWidth={1.5} aria-hidden />
          Present
        </button>
        <IconButton label="Dismiss the guide" onClick={onDismiss}>
          <X size={14} strokeWidth={1.5} aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}

function GuideStep(props: {
  readonly done: boolean;
  readonly label: string;
  readonly action: string;
  readonly onAction: () => void;
  readonly icon: ReactElement;
}): ReactElement {
  const { done, label, action, onAction, icon } = props;
  return (
    <span className="guide-step" data-done={done}>
      {done ? (
        <Check size={12} strokeWidth={1.5} aria-hidden />
      ) : (
        <Circle size={8} strokeWidth={1.5} aria-hidden />
      )}
      {icon}
      <span>{label}</span>
      <button type="button" className="guide-action" onClick={onAction}>
        {action}
      </button>
    </span>
  );
}
