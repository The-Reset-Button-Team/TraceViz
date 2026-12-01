import * as React from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  AlertTriangle,
  BookOpen,
  Check,
  HelpCircle,
  Pause,
  X,
} from "lucide-react";

const ZERO_EVIDENCE_LABEL = /^Passes checks \(0 inputs\)$/;
const FAILURE_LABEL = /^Fails: (.+) @ step (\d+)$/;

/**
 * Zero-input "checks" are no evidence: they must read as neutral, never as a
 * success. Fork-engineer owns the canonical label text; the UI only makes sure
 * a remaining legacy label is not presented as a pass.
 */
export function isZeroEvidenceLabel(label: string): boolean {
  return ZERO_EVIDENCE_LABEL.test(label);
}

/** Display text for a trust label, with an honest fallback for zero evidence. */
export function trustLabelText(label: string, zeroEvidence = "Not checked"): string {
  return isZeroEvidenceLabel(label) ? zeroEvidence : label;
}

export type IconButtonProps = {
  readonly label: string;
  readonly onClick?: (() => void) | undefined;
  readonly disabled?: boolean | undefined;
  readonly pressed?: boolean | undefined;
  readonly children: React.ReactNode;
  readonly type?: "button" | "submit" | undefined;
};

export function IconButton(props: IconButtonProps): React.ReactElement {
  const { label, onClick, disabled, pressed, children, type = "button" } = props;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type={type}
          className="icon-button"
          aria-label={label}
          aria-pressed={pressed}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tooltip" sideOffset={6} side="bottom">
          {label}
          <Tooltip.Arrow className="tooltip-arrow" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export type TrustBadgeProps = {
  readonly label: string;
  /** Honest text for a zero-input "Passes checks" label; neutral either way. */
  readonly zeroEvidence?: string | undefined;
};

export function TrustBadge(props: TrustBadgeProps): React.ReactElement {
  const { label, zeroEvidence } = props;
  const zeroEvidenceSeen = isZeroEvidenceLabel(label);
  const text = trustLabelText(label, zeroEvidence);
  const head = text.split(":")[0] ?? text;
  let tone: "neutral" | "accent" | "danger" | "success" = "neutral";
  let icon: React.ReactNode = <BookOpen size={14} strokeWidth={1.5} aria-hidden />;
  // Only a positive number of checked inputs may be green.
  if (zeroEvidenceSeen) {
    tone = "neutral";
    icon = <BookOpen size={14} strokeWidth={1.5} aria-hidden />;
  } else if (head === "Reference") {
    tone = "neutral";
    icon = <BookOpen size={14} strokeWidth={1.5} aria-hidden />;
  } else if (head.startsWith("Passes checks")) {
    tone = "success";
    icon = <Check size={14} strokeWidth={1.5} aria-hidden />;
  } else if (head === "Fails") {
    tone = "danger";
    icon = <X size={14} strokeWidth={1.5} aria-hidden />;
  } else if (head === "Error") {
    tone = "danger";
    icon = <AlertTriangle size={14} strokeWidth={1.5} aria-hidden />;
  } else if (head === "Stopped") {
    tone = "neutral";
    icon = <Pause size={14} strokeWidth={1.5} aria-hidden />;
  }
  const failure = FAILURE_LABEL.exec(text);
  return (
    <span
      className="trust-badge"
      data-tone={tone}
      title={label}
      role="status"
      aria-label={`Trust label: ${text}`}
    >
      {icon}
      <span className="trust-badge-text">
        {failure === null ? (
          text
        ) : (
          <>
            <span className="trust-badge-step">@ step {failure[2]}</span>{" "}
            <span className="trust-badge-reason">Fails: {failure[1]}</span>
          </>
        )}
      </span>
    </span>
  );
}

export function Kbd(props: { readonly children: React.ReactNode }): React.ReactElement {
  return <kbd className="kbd">{props.children}</kbd>;
}

export function HelpIcon(): React.ReactElement {
  return <HelpCircle size={16} strokeWidth={1.5} aria-hidden />;
}

export function Button(props: {
  readonly children: React.ReactNode;
  readonly onClick?: (() => void) | undefined;
  readonly disabled?: boolean | undefined;
  readonly variant?: "default" | "primary" | "quiet" | "danger" | undefined;
  readonly type?: "button" | "submit" | undefined;
  readonly ariaLabel?: string | undefined;
  readonly fullWidth?: boolean | undefined;
  readonly testId?: string | undefined;
}): React.ReactElement {
  const {
    children,
    onClick,
    disabled,
    variant = "default",
    type = "button",
    ariaLabel,
    fullWidth,
    testId,
  } = props;
  return (
    <button
      type={type}
      className={`button${fullWidth === true ? " button-full" : ""}`}
      data-variant={variant}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}
