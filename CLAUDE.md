# TraceViz — Claude Code context

Trace-first CS visualizer. **Python decides WHAT happens. The LLM only decides HOW it is shown.**

The canonical contract is [`docs/vta-spec.md`](docs/vta-spec.md) (VTA v1.0). If code and spec disagree,
the spec wins — or the spec is wrong and must be fixed *first*, deliberately.

---

## Golden rules

1. **Simulator → trace → validator → renderer.** The renderer never computes algorithm state.
2. **Never let the LLM author state.** LLMs translate verified traces into presentation and explanations.
3. **VTA is presentation-free.** Colors, coordinates, durations, themes belong in RSL only.
4. **Stable IDs, contiguous seq.** `seq = 0..n-1`, `event_id = ev_0000...`; visual edges/arrows
   reference entity IDs, never coordinates.
5. **Adding an algorithm = one simulator + fixture + primitive mapping.** No new drawing code.
6. **Tests are written from the spec, not from the implementation.** That is why `validator-tester`
   is a separate agent from `sim-author`.
7. **Done = `pytest` green + red-team finds zero escapes.** Do not claim capabilities that are not implemented.

---

## Repo map

| Path | Owns | Notes |
|---|---|---|
| `docs/vta-spec.md` | The trace contract | Frozen by `vta-guardian`; everyone consumes |
| `packages/vta/` | Schema, Pydantic models, reducer, versioning | `schema/vta_v1.json` + `models.py` + `reducer.py` must move together |
| `packages/simulators/` | Deterministic algorithms | `sorting/`, `searching/`, `graph/`, `structures/` |
| `packages/rsl/` | Render Specification Layer | Presentation only, keyed by stable IDs |
| `packages/renderers/` | Manim renderer + primitive manifest | Consumes VTA + RSL; never recomputes state |
| `apps/api/` | FastAPI service | Interactive preview reads the trace directly |
| `apps/web/` | Trace viewer + playback | Framework not finalized yet |
| `tests/unit/`, `tests/property/`, `tests/contract/`, `tests/integration/` | Test suites | Fixtures in `tests/fixtures/` |
| `.claude/` | Agent/skill/hook setup | See `docs/claude-setup.md` |

---

## Commands

```bash
python -m pytest -q                       # root suite (tests/; fast)
python -m pytest tests/unit -q            # unit only
python -m pytest tests/property -q        # property-based (hypothesis)
python -m pytest apps/api/tests -q        # API tests, once they exist
python .claude/scripts/vta_check.py <trace.json>   # schema -> pydantic -> replay -> final_state
python .claude/scripts/vta_check.py <trace.json> --up-to 7   # inspect state after seq 7
```

Web commands (`npm run dev:web`, `npm run test:web`) only work after `apps/web/package.json` exists.
Do not pretend they pass before then.

---

## The VTA lockstep rule

Any change to the event catalogue or trace shape updates **all** of these in one change set:

1. `docs/vta-spec.md`
2. `packages/vta/schema/vta_v1.json`
3. `packages/vta/models.py` (payload model + discriminated union)
4. `packages/vta/reducer.py` (`_reduce_*` + `_REDUCERS`)
5. `packages/vta/versioning.py` (only when the version changes)
6. `packages/vta/__init__.py` exports
7. Tests (hand off to `validator-tester`)

Additive changes stay in v1.x. Breaking changes need a new schema file and a version bump.
Never put presentation metadata into VTA.

---

## Layer rules

- **Simulators** are pure and deterministic: same input → byte-identical events, IDs, ordering.
  Import nothing from renderers, RSL, FastAPI, or LLM code.
- **Trace events assert pre-state.** `compare` carries `left`/`right`, `swap` carries `before`/`after`,
  `write` carries `old_value`. This is what makes corruption detectable on replay.
- **`final_state` is produced by replaying your own events**, then asserting it matches. Never compute
  `final_state` independently in a way that can drift.
- **API** returns the raw VTA trace immediately for interactive preview; LLM/Manim work is a separate,
  optional path. The LLM must never be on the critical path for step-through.
- **Renderer** maps every event type to a named primitive and asserts 1:1 coverage. A new algorithm
  must not require new drawing code.
- **Web** derives every frame from the trace. State inspector shows semantic state, not styling.

---

## Visual rules (hard fail)

Paper background, ink structure, **one** vermilion signal color. No gradients, glow, glassmorphism,
emoji icons, stock illustrations, three-card grids, or decorative color. Animate transform/opacity only.
Keyboard focus rings and `prefers-reduced-motion` are required. Full checklist: [`docs/DESIGN.md`](docs/DESIGN.md).

---

## Agents and skills

| Need | Use |
|---|---|
| New simulator / algorithm | `sim-author`, then `/add-simulator` |
| Tests from the spec, corruption tests | `validator-tester` |
| Event catalogue / schema / reducer change | `vta-guardian`, then `/vta-compat-check` |
| Primitives, RSL, Manim renderer | `animation-builder` |
| FastAPI service | `api-builder` |
| Web viewer / playback UI | `web-ui` |
| Adversarial validation | `red-team` (read-only) |
| Visual QA | `design-reviewer` (read-only), `/design-check` |
| A failing replay | `/trace-debug` |

Full roster, phases, hooks, and cautions: [`docs/claude-setup.md`](docs/claude-setup.md).

---

## Known gaps (do not paper over)

- The VTA v1.0 catalogue has no B-tree `split_node` / key-promotion event and no LRU page
  `load` / `evict` event. `packages/simulators/structures/` and the LRU work need a catalogue
  extension through `vta-guardian` first. Report the gap; do not encode it as a fake `write`.
- `apps/web` is an empty scaffold (`.gitkeep` only). Its framework is not chosen yet.
- Manim is not a declared dependency. Keep renderer imports optional so tests run without it.

---

## Stop and report instead of guessing

Stop when the spec is ambiguous, when a change would alter the VTA contract without a version
decision, or when an algorithm needs a primitive that does not exist. Say exactly what is missing.
