import { ALGORITHM_REGISTRY } from "@traceviz/algos";
import { t } from "../i18n/en";
import { exampleInputText } from "../lib/trace";
import { useLabStore } from "../store/useLabStore";

type InputPanelProps = {
  open: boolean;
  onToggle: () => void;
};

export function InputToggleButton({
  open,
  onToggle,
}: InputPanelProps): JSX.Element {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-ink hover:bg-[var(--surface-3)]"
    >
      <span aria-hidden="true" className="font-mono text-[10px] text-muted">
        {open ? "▼" : "▶"}
      </span>
      <span>{t.input}</span>
    </button>
  );
}

export function InputPanelDrawer({ open }: { open: boolean }): JSX.Element | null {
  const algorithmId = useLabStore((state) => state.algorithmId);
  const inputText = useLabStore((state) => state.inputText);
  const error = useLabStore((state) => state.error);
  const validating = useLabStore((state) => state.validating);
  const setInputText = useLabStore((state) => state.setInputText);
  const run = useLabStore((state) => state.run);
  const algorithm = ALGORITHM_REGISTRY[algorithmId];

  if (!open) {
    return null;
  }

  return (
    <div className="border-b border-line bg-[var(--surface-1)]">
      <div className="mx-auto grid w-full max-w-[1600px] gap-3 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_240px]">
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-muted">JSON</span>
          <textarea
            value={inputText}
            onChange={(event) => setInputText(event.target.value)}
            spellCheck={false}
            rows={5}
            className="w-full resize-y rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-3 py-2 font-mono text-xs text-ink"
            aria-label="Trace input JSON"
          />
        </label>

        <div className="grid content-start gap-2 text-xs">
          <label className="grid gap-1">
            <span className="font-medium text-muted">{t.preset}</span>
            <select
              key={algorithmId}
              defaultValue="0"
              onChange={(event) =>
                setInputText(
                  exampleInputText(algorithmId, Number(event.target.value)),
                )
              }
              className="min-h-[36px] rounded-[var(--radius-control)] border border-line bg-[var(--surface-0)] px-2.5 py-1 text-ink"
            >
              {algorithm.examples.map((_, index) => (
                <option key={String(index)} value={String(index)}>
                  Example {String(index + 1)}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={run}
            disabled={validating}
            aria-busy={validating}
            className="min-h-[36px] rounded-[var(--radius-control)] border border-ink bg-ink px-3 py-1.5 font-medium text-paper hover:opacity-90 disabled:opacity-60"
          >
            {validating ? t.verifyingTrace : t.run}
          </button>

          {error === null ? null : (
            <p role="alert" className="border-l-2 border-vermilion pl-2 text-vermilion">
              <span className="font-semibold">{t.inputError}: </span>
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
