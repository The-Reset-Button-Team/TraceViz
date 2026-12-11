---
name: add-program
description: Checklist for adding a reference program to an existing Topic Pack, or a new Topic Pack (structure + builtins + oracle). Use when asked to add an algorithm or subject.
---
# Add a program or a pack

**New program on an existing pack** (for example insertion sort on `arrays`):
1. Spec check: it uses only the pack's builtins and events. If it needs more, it is a pack change (below).
2. Write the TraceScript in `src/packs/<pack>/programs/<name>.ts` with readable code and per-line `notes` (`{placeholders}` only, no digits). Add `aliases` and `tags` so welcome-page search finds it.
3. The pack's oracle already judges it. Tests (validator-tester): fuzz on 200 seeded inputs, 30-mutation sweep.
4. Red-team run. Zero escapes before merge.

**New pack** (for example trees):
1. Spec first: add the pack to `docs/vta-spec.md` section 10 (structure, new events, builtins, oracle checks, limits).
2. Implement `initState`, `builtins` (read-only), `reducers`, `oracle.ts` (independent of `src/lang`), `generateInput`, programs.
3. Add or reuse a renderer layout template; if new, `primitives-builder` adds it (read-only from events).
4. Enable the chip on the welcome page by moving it from `soon` to active only when the oracle and tests pass.
Done when: label `Reference` appears, forks and Break-the-Code work, mutants are flagged with correct sentences.
