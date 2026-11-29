import {
  ALGORITHM_IDS,
  ALGORITHM_REGISTRY,
  type AlgorithmId,
} from "@traceviz/algos";
import { t } from "../i18n/en";
import { useLabStore } from "../store/useLabStore";
import { VerifiedBadge } from "./VerifiedBadge";

export function TopBar(): JSX.Element {
  const algorithmId = useLabStore((state) => state.algorithmId);
  const selectAlgorithm = useLabStore((state) => state.selectAlgorithm);

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold tracking-tight">
            {t.appTitle}
          </h1>
          <p className="text-xs text-muted">{t.tagline}</p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="algorithm-select"
            className="text-xs text-muted"
          >
            {t.algorithm}
          </label>
          <select
            id="algorithm-select"
            value={algorithmId}
            onChange={(event) =>
              selectAlgorithm(event.target.value as AlgorithmId)
            }
            className="border border-line bg-paper px-2 py-1 text-xs"
          >
            {ALGORITHM_IDS.map((id) => (
              <option key={id} value={id}>
                {ALGORITHM_REGISTRY[id].title}
              </option>
            ))}
          </select>
        </div>

        <VerifiedBadge />
      </div>
    </header>
  );
}
