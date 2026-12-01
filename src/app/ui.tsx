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
import type { TrustLabel } from "../vta/types";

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

export function TrustBadge(props: { readonly label: TrustLabel }): React.ReactElement {
  const { label } = props;
  const head = label.split(":")[0] ?? label;
  let tone: "neutral" | "accent" | "danger" | "success" = "neutral";
  let icon: React.ReactNode = <BookOpen size={14} strokeWidth={1.5} aria-hidden />;
  if (head === "Reference") {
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
  return (
    <span
      className="trust-badge"
      data-tone={tone}
      title={label}
      role="status"
      aria-label={`Trust label: ${label}`}
    >
      {icon}
      <span className="trust-badge-text">{label}</span>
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
}): React.ReactElement {
  const {
    children,
    onClick,
    disabled,
    variant = "default",
    type = "button",
    ariaLabel,
    fullWidth,
  } = props;
  return (
    <button
      type={type}
      className={`button${fullWidth === true ? " button-full" : ""}`}
      data-variant={variant}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}
