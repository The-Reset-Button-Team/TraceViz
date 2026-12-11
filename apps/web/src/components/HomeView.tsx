import {
  ALGORITHM_IDS,
  ALGORITHM_REGISTRY,
  type AlgorithmId,
} from "@traceviz/algos";
import { t } from "../i18n/en";
import { useLabStore, type Mode } from "../store/useLabStore";
import { BentoGrid, BentoGridItem } from "./ui/bento-grid";
import { CardHoverEffect } from "./ui/card-hover-effect";
import { FlipWords } from "./ui/flip-words";
import { GridBackground } from "./ui/grid-background";
import { TextGenerateEffect } from "./ui/text-generate-effect";

type HomeViewProps = {
  onEnterLab: () => void;
};

const MODE_TILES: ReadonlyArray<{
  mode: Mode;
  title: string;
  description: string;
}> = [
  { mode: "watch", title: t.watch, description: t.modeDescWatch },
  { mode: "predict", title: t.predict, description: t.modeDescPredict },
  { mode: "simulate", title: t.simulate, description: t.modeDescSimulate },
  { mode: "bug-hunt", title: t.bugHunt, description: t.modeDescBugHunt },
];

const PIPELINE_STEPS = [
  "Execute",
  "Trace",
  "Visualize",
  "Interact",
  "Learn",
  "Evaluate",
] as const;

export default function HomeView({ onEnterLab }: HomeViewProps): JSX.Element {
  const algorithmId = useLabStore((state) => state.algorithmId);
  const selectAlgorithm = useLabStore((state) => state.selectAlgorithm);
  const setMode = useLabStore((state) => state.setMode);

  const items = ALGORITHM_IDS.map((id) => {
    const mod = ALGORITHM_REGISTRY[id];
    return {
      id,
      title: mod.title,
      meta: `${String(mod.pseudocode.length)} lines · ${String(mod.invariants.length)} invariants`,
    };
  });

  return (
    <GridBackground variant="grid" className="flex-1 bg-paper">
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8">
        <section className="rounded-[var(--radius-plate)] border border-line bg-paper p-6">
          <p className="font-mono text-xs uppercase tracking-wide text-muted">
            {t.tagline}
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            <TextGenerateEffect text="See every step. Prove every frame." />{" "}
            <FlipWords words={[t.watch, t.predict, t.simulate, t.bugHunt]} />
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onEnterLab}
              className="rounded-[var(--radius-control)] border border-ink bg-ink px-4 py-2 text-xs font-medium text-paper hover:opacity-90"
            >
              Open Practice Lab
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Practice Modes
          </h3>
          <BentoGrid>
            {MODE_TILES.map((tile) => (
              <BentoGridItem
                key={tile.mode}
                title={tile.title}
                description={tile.description}
                onClick={() => {
                  setMode(tile.mode);
                  onEnterLab();
                }}
              />
            ))}
          </BentoGrid>
        </section>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Verified Algorithms ({String(ALGORITHM_IDS.length)})
          </h3>
          <CardHoverEffect
            items={items}
            activeId={algorithmId}
            onSelect={(id) => {
              selectAlgorithm(id as AlgorithmId);
              onEnterLab();
            }}
          />
        </section>

        <section className="rounded-[var(--radius-plate)] border border-line bg-paper p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
            Verification Pipeline
          </h3>
          <ol className="flex flex-wrap items-center gap-2 font-mono text-xs">
            {PIPELINE_STEPS.map((step, idx) => (
              <li
                key={step}
                className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-paper-raised px-2.5 py-1 text-ink"
              >
                <span className="text-muted">{String(idx + 1)}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </GridBackground>
  );
}
