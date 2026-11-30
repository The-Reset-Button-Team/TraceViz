import { ALGORITHM_REGISTRY } from "@traceviz/algos";
import { t } from "../i18n/en";
import { exampleInputText } from "../lib/trace";
import { useLabStore } from "../store/useLabStore";

export function InputPanel(): JSX.Element {
  const algorithmId = useLabStore((state) => state.algorithmId);
  const inputText = useLabStore((state) => state.inputText);
  const error = useLabStore((state) => state.error);
  const validating = useLabStore((state) => state.validating);
  const setInputText = useLabStore((state) => state.setInputText);
  const run = useLabStore((state) => state.run);
  const algorithm = ALGORITHM_REGISTRY[algorithmId];

  return (
    <details className="mx-auto w-full max-w-[1600px] px-4 py-2">
      <summary className="cursor-pointer select-none text-xs font-medium text-muted">
        {t.input}
      </summary>
      <div className="mt-2 grid gap-2 lg:grid-cols-[minmax(0,1fr)_240px]">
        <label className="grid gap-1 text-xs">
          <span className="text-muted">JSON</span>
          <textarea
            value={inputText}
            onChange={(event) => setInputText(event.target.value)}
            spellCheck={false}
            rows={7}
            className="w-full resize-y border border-line bg-paper px-2 py-1 font-mono text-xs"
            aria-label="Trace input JSON"
          />
        </label>

        <div className="grid content-start gap-2 text-xs">
          <label className="grid gap-1">
            <span className="text-muted">{t.preset}</span>
            <select
              key={algorithmId}
              defaultValue="0"
              onChange={(event) =>
                setInputText(
                  exampleInputText(algorithmId, Number(event.target.value)),
                )
              }
              className="border border-line bg-paper px-2 py-1"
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
            className="border border-ink bg-ink px-3 py-1.5 font-medium text-paper hover:bg-vermilion disabled:opacity-60"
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
    </details>
  );
}
