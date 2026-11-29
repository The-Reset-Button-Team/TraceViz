# Team Onboarding Prompts

Use this when someone imports the project or starts a new Claude Code session. Replace the
placeholders in brackets. The detailed tasks live in [`docs/m4-m7-plan.md`](m4-m7-plan.md); these
prompts tell a new person exactly where to begin.

---

## 1. Get the project running

```bash
git clone <repo-url>
cd TraceViz
corepack enable
corepack pnpm install
corepack pnpm test
corepack pnpm typecheck
corepack pnpm build:web
```

M1–M3 currently live on `feat/verified-algorithm-lab-m1-m3` (commit `1974f52`). Merge that branch
to `main` before starting M4, or branch from it. If the branch is not pushed yet, ask the owner.
`apps/api` is intentionally empty until M4.

---

## 2. Read before coding

1. [`CLAUDE.md`](../CLAUDE.md) — rules, commands, invariants.
2. [`docs/m4-m7-plan.md`](m4-m7-plan.md) — milestones, ownership, frozen contracts, gates.
3. [`docs/DESIGN.md`](DESIGN.md) — visual pass/fail contract.
4. `packages/core/src/schema.ts` — the trace contract every layer consumes.

**Current state:** M1 (core + 9 algorithms + tests), M2 (Watch / Predict / Bug-Hunt), and M3
(Why/Why-not + Be the Computer) are complete. 224 tests pass. Do not redo them.

**Non-negotiables**
- Nothing reaches the learner unless deterministic code replay-verified it.
- The LLM only rephrases trace predicates and hints; it never executes, grades, or states facts.
- The UI contains no algorithm logic; every frame comes from replay.
- Strict TypeScript, no `any`; tests with every change; no features beyond the milestone.
- Commit messages are plain and human. **No AI co-author line.**

---

## 3. Master prompt (any teammate)

Copy this, fill `[ROLE]` and `[MILESTONE]`, and paste into Claude Code.

```text
You are joining the Verified Algorithm Practice Lab in this repository.

Read first, in this order:
1. CLAUDE.md
2. docs/m4-m7-plan.md
3. docs/DESIGN.md
4. packages/core/src/schema.ts

Current state: M1-M3 are complete (core, 9 algorithms, web Watch/Predict/Simulate/Bug-Hunt,
Why/Why-not). Do not redo them. Run:
  corepack pnpm install
  corepack pnpm test
  corepack pnpm typecheck
  corepack pnpm build:web

My role: [A = platform/backend | B = web/product | C = AI/quality/data].
My milestone: [M4 | M5 | M6 | M7].

Rules:
- Respect the file ownership in docs/m4-m7-plan.md section 1.
- Freeze the API/DB/env contracts at Gate 0; do not invent a parallel schema.
- Add tests with each change; keep the full suite and typecheck green.
- Do not change packages/core or packages/algos contracts without A+C review.
- The LLM may only rephrase trace predicates and hints.
- Do not add features beyond the current milestone.
- Commit in plain, human language with no AI co-author line.

Before editing, tell me:
1. the files you own for this milestone,
2. the first 3 ordered tasks from the plan,
3. any contract that is still ambiguous.

Then start with the first task only, run the checks, and report in 10 lines or fewer.
Stop and ask if a spec is ambiguous instead of guessing.
```

---

## 4. Role prompts

### Person A — Platform / Backend

```text
You are Person A (Platform/Backend) on the Verified Algorithm Practice Lab.

Read CLAUDE.md and docs/m4-m7-plan.md sections 1, 3, 4, 5, and 7.

You own:
- apps/api/** except apps/api/src/llm/**
- Drizzle schema and migrations
- auth, sessions, OAuth, classes, attempts, reports, study data
- Docker, security headers, structured logging

You do not edit apps/web/**, apps/api/src/llm/**, or e2e/**.

Order of work:
M4 A1: Fastify + Drizzle + Postgres skeleton, config validation, health endpoints, migrations.
M4 A2: email/OAuth auth, roles, sessions, CSRF.
M4 A3: classes, join codes, attempt ingestion.
M4 A4: misconception report + CSV.
M5 A1: POST /tutor/hint route, trace revalidation, request limits.
M6 A1-A2: study tables, block randomization, tests, export, GDPR/retention.
M7 A1: Docker, compose, security, observability.

First task: Gate 0 API skeleton + frozen zod schemas + migrations for Appendix A.
Run corepack pnpm test and typecheck. Report the first blocker.
```

### Person B — Web / Product

```text
You are Person B (Web/Product) on the Verified Algorithm Practice Lab.

Read CLAUDE.md, docs/m4-m7-plan.md sections 1, 3, 4, 5, 6, and docs/DESIGN.md.

You own apps/web/** only. You do not edit apps/api/**, packages/core/**, or e2e/**.
Use apps/web/src/types/api.ts and mocks until A's routes are live.

Order of work:
M4 B1: login/register/OAuth/logout, session bootstrap, role guards, CSRF handling.
M4 B2: class join/create, class list, teacher report table, CSV download.
M5 B1: hint ladder (question -> pointer -> answer after 3 failed attempts), rephrase action,
fallback state, aria-live.
M6 B1: consent screen, arm-specific study flow, pre/post/delayed test screens, flag gating.
M7 B1-B2: WCAG 2.2 AA, keyboard-only, reduced motion, i18n strings, mobile, LCP < 2s,
500-event validator in a Web Worker, 60fps.

First task: agree data-testid names + API types/mocks, then build the auth screens against the
frozen schemas. Do not wait for the backend. Run typecheck, tests, and build:web.
```

### Person C — AI / Quality / Data

```text
You are Person C (AI/Quality/Data) on the Verified Algorithm Practice Lab.

Read CLAUDE.md and docs/m4-m7-plan.md sections 1, 3, 4, 5, 6, and Appendices C-D.

You own:
- apps/api/src/llm/** (provider interface, prompts, filter integration)
- e2e/**
- scripts/benchmark*
- GitHub Actions, dependency audit, release checks
- contract/security/privacy tests

You do not edit apps/api routes/services or apps/web/**.

Order of work:
M4 C1: contract test skeleton, auth/role/CSRF tests, migration test, Playwright auth/class.
M5 C1: TutorProvider interface, mock provider, versioned prompts v1, timeout/retry/rate limit,
adversarial filter suite, template fallback.
M6 C1: trace-fidelity / corruption-rejection / learning-effects reports, benchmark script,
anonymized export analysis.
M7 C1: CI (lint, typecheck, unit, property, API, E2E, axe, audit), pinned actions, artifacts.

First task: Gate 0 contract test skeleton + mock provider + adversarial reply fixtures.
Prove that a leaked or trace-contradicting reply falls back to the template. Run the suite.
```

---

## 5. Milestone kickoff prompts

### M4 — API, auth, classes, dashboard

```text
Implement M4 from docs/m4-m7-plan.md section 3.

Gate 0 first: freeze the error envelope, auth model, attempt contract, DB schema, env names,
and web API types. Do not start feature code until A, B, and C agree.

A: Fastify/Drizzle/Postgres skeleton -> auth -> classes/attempts -> report + CSV.
B: auth UI -> class UI -> teacher report/CSV UI, against mocks until A lands.
C: contract tests -> auth/CSRF/role tests -> migration test -> E2E auth/class + axe.

Acceptance: all routes covered, 401/403/422 exact, report counts match SQL, CSV opens cleanly,
no LLM call, M4 screens pass axe. Gate 1 signed.
```

### M5 — Tutor + filter

```text
Implement M5 from docs/m4-m7-plan.md section 4.

C first: TutorProvider interface, mock + one real provider, timeout/retry/rate limit, versioned
prompts v1, server-side template via renderPredicate, filter via filterTutorReply, adversarial
mock replies. A: POST /tutor/hint with trace revalidation, auth, limits, logging. B: hint ladder
and rephrase UI with a visible template/LLM source and fallback.

Acceptance: every reply is filtered; leaks/contradictions fall back to the template; answer only
after 3 failed attempts; no learner PII reaches the provider; prompt version in response + logs.
Gate 2 signed.
```

### M6 — Study mode + metrics

```text
Implement M6 from docs/m4-m7-plan.md section 5.

A: study_consents / study_assignments / study_events, STUDY_MODE flag, block randomization,
pre/post/delayed schedule, export, GDPR delete, retention. B: consent + arm-specific flow +
test screens; flag off means no UI or extra events. C: trace-fidelity, corruption-rejection, and
learning-effects reports as separate outputs; benchmark script; anonymized export analysis.

Acceptance: assignment reproducible and balanced; export has pseudonymous study_id only; PII scan
passes; delete/export complete; flag-off path clean. Gate 3 signed.
```

### M7 — Hardening

```text
Implement M7 from docs/m4-m7-plan.md section 6.

A: multi-stage Dockerfiles, compose (web/api/db), migrations on boot, CSP/CSRF/rate limits,
secrets, pino logs, request IDs, health, error tracking. B: WCAG 2.2 AA, keyboard-only, focus,
aria-live, reduced motion, colour-blind states, i18n, mobile, LCP < 2s, Web Worker validation,
60fps. C: CI with lint/typecheck/unit/property/API/E2E/axe/build/audit, pinned actions, artifacts,
benchmark in CI.

Acceptance: clean clone + docker compose up healthy; CI green; axe zero serious/critical;
performance budgets met; Gate 4 and release checklist signed.
```

---

## 6. Gates, branches, and reporting

| Gate | Evidence |
|---|---|
| Gate 0 | API/DB/env schemas frozen; contract test skeleton red for the right reasons |
| Gate 1 | M4 contract + auth/class E2E + axe green |
| Gate 2 | M5 adversarial filter suite + tutor E2E green |
| Gate 3 | M6 privacy/export/randomization tests + benchmark green |
| Gate 4 | M7 CI, Docker, axe, performance budgets green |

Branch names: `a/m4-auth`, `b/m4-dashboard`, `c/m4-tests`, etc. One milestone per family.
PRs stay small, include tests, and get one reviewer from another track. Migrations: A writes,
C reviews. API schema changes: A+C review, B notified. Prompt changes: C bumps the version and
updates the adversarial suite.

After each work block: `corepack pnpm test`, `corepack pnpm typecheck`, and the relevant E2E/build.
Report in 10 lines or fewer: what changed, tests, blocker, next task.

---

## 7. First-day checklist

- [ ] Clone the repo and check out the M1–M3 branch (or `main` after merge).
- [ ] `corepack pnpm install && corepack pnpm test && corepack pnpm typecheck`.
- [ ] Read `CLAUDE.md`, `docs/m4-m7-plan.md`, `docs/DESIGN.md`, `packages/core/src/schema.ts`.
- [ ] Confirm your role (A/B/C) and file ownership.
- [ ] Agree the Gate 0 contracts with the other two people.
- [ ] Create your milestone branch.
- [ ] Start the first ordered task; do not skip ahead.
- [ ] Commit in plain human language, no AI co-author line.
