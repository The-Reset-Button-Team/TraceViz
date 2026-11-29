import { useLabStore } from "../store/useLabStore";
import { BugHuntPanel } from "./BugHuntPanel";
import { PredictPanel } from "./PredictPanel";
import { SimulatePanel } from "./SimulatePanel";

export function ModePanel(): JSX.Element | null {
  const mode = useLabStore((state) => state.mode);
  if (mode === "predict") {
    return <PredictPanel />;
  }
  if (mode === "simulate") {
    return <SimulatePanel />;
  }
  if (mode === "bug-hunt") {
    return <BugHuntPanel />;
  }
  return null;
}
