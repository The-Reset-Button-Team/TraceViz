# M4–M7 Delivery Plan — Verified Algorithm Practice Lab

Status: M1–M7 complete. Audience: the three-person build team.
Rule: nothing reaches the learner unless deterministic code replay-verified it.

Ready-to-paste onboarding prompts for each role and milestone:
[`docs/team-onboarding-prompts.md`](team-onboarding-prompts.md).

---

## 0. Baseline you inherit

- `packages/core`: zod trace schema v1.0, immutable reducer, validator (schema → replay → finalState →
  invariants), corruption, exact grader, hints, tutor filter, metrics, hash.
- `packages/algos`: 9 algorithms + registry; each has generator, invariants, pseudocode.
- `apps/web`: React/Vite/Tailwind/Zustand. Watch, Predict, Simulate (Be the Computer), Bug-Hunt;
  event rail with Why / Why-not template answers.
- Tests: 224 Vitest tests, including 135,000 seeded corruptions; strict TypeScript; production build.
- Commands: `corepack pnpm test`, `corepack pnpm typecheck`, `corepack pnpm dev:web`,
  `corepack pnpm build:web`.

Do not change `packages/core` or `packages/algos` contracts without all three people agreeing.

---

## 1. Team ownership

| Person | Owns | Does not edit |
|---|---|---|
| **A — Platform / Backend** | `apps/api/**` except `llm/**`; `drizzle/` + migrations; auth; classes; attempts; reports; study data; Docker; security headers | `apps/web/**`, `apps/api/src/llm/**`, `e2e/**` |
| **B — Web / Product** | `apps/web/**`; auth screens; classes/dashboard; tutor UI; study UI; a11y; i18n; performance | `apps/api/**` (except typed client assumptions), `e2e/**` |
| **C — AI / Quality / Data** | `apps/api/src/llm/**`; prompts; filter integration; `e2e/**`; benchmarks; metrics reports; CI; dependency audit | `apps/api` routes/services, `apps/web/**` |

Shared and frozen by review: API schemas (`apps/api/src/schemas/`), web API types
(`apps/web/src/types/api.ts`), environment names, DB migrations (A writes, C reviews), prompt versions (C writes, A consumes).

Review matrix: B reviews A's user-facing responses; A reviews B's API calls; C reviews prompts and
filters; A+C review every migration. No self-merge on shared contracts.

---

## 2. Freeze these before parallel work (Day 0, all three)

1. **API error envelope**: `{ error: { code, message, requestId } }`.
2. **Auth model**: httpOnly `sid` cookie, Secure in prod, SameSite=Lax, server-side sessions,
   CSRF double-submit token, OAuth state + PKCE.
3. **Attempt contract**: batch `POST /attempts`, idempotent by `(learnerId, clientAttemptId)`.
4. **Tutor contract** (M5):
   ```json
   POST /tutor/hint
   { "algorithm": "bubble_sort", "input": { "array": [5,1,4,2,8,3] },
     "seq": 7, "level": "pointer",
     "attempts": [{ "seq": 7, "correct": false }] }
   ```
   Response:
   ```json
   { "hint": "...", "source": "template|llm", "promptVersion": "v1",
     "filtered": true, "filterReason": null }
   ```
   Server regenerates and validates the trace with `@traceviz/core` + `@traceviz/algos`; never trusts
   a client-supplied trace hash as proof.
5. **DB schema** in Appendix A; freeze table and column names.
6. **Env names** in Appendix B.
7. Feature flags: `STUDY_MODE`, `TUTOR_ENABLED`.

Gate 0: A creates the Fastify skeleton and OpenAPI/zod schemas; B points the web app at
`apps/web/src/types/api.ts` mocks; C writes contract tests against the schemas. All three agree.

---

## 3. M4 — API, auth, classes, teacher dashboard

Goal: stateless Fastify + Postgres API; email/OAuth auth; roles; classes with join codes; attempt
ingestion; per-learner misconception report and CSV. No LLM.

### Ordered tasks

**A1 (first, blocking): scaffold + database**
- `apps/api`: Fastify 5, zod type provider, pino, `@fastify/cookie`, `@fastify/helmet`,
  `@fastify/rate-limit`, `@fastify/cors` (allowlist), Drizzle + `postgres` driver.
- Migrations for Appendix A; seed script with one teacher, one learner, one class.
- `GET /healthz`, `GET /readyz` (checks DB).
- Config loader validates env with zod; no secret defaults in production.

**A2: auth + roles**
- `POST /auth/register` (learner default; teacher only if `ALLOW_TEACHER_SIGNUP=true`), argon2id
  password hash, `POST /auth/login`, `POST /auth/logout`, `GET /me`.
- OAuth: `GET /auth/oauth/:provider`, `GET /auth/oauth/:provider/callback` for GitHub and Google;
  state + PKCE; link `oauth_accounts`.
- Session table, rotation on login, expiry, role claim; `requireRole("teacher")` guard.
- CSRF: issue token via `GET /auth/csrf`; require `x-csrf-token` on mutating requests.

**A3: classes + attempts**
- `GET /classes` (teacher: owned, learner: joined), `POST /classes` (teacher),
  `POST /classes/join` by code, `GET /classes/:id`.
- `POST /attempts` batch: validate every event's `algorithm` against the registry, `seq` against
  the trace range supplied; store `traceHash`, `mode`, `seq`, `eventType`, `chosen`, `correct`,
  `latencyMs`, `clientAttemptId`. Idempotent; 409 on conflicting replay is not needed — ignore duplicates.
- `GET /me/attempts?algorithm=&since=`.

**A4: misconception report + CSV**
- `GET /classes/:id/report`: aggregate `attempt_events` by learner, algorithm, concept (`eventType`),
  and `seq`; return attempts, mispredictions, accuracy. No LLM.
- `GET /classes/:id/report.csv`: same, streaming CSV; UTF-8; stable column order.
- Learner IDs pseudonymized in CSV (`learner_ref` = short HMAC), email only if teacher owns class.

**B1 (parallel after Gate 0): auth UI**
- Login/register/OAuth buttons; session bootstrap via `GET /me`; logout; route guards for
  learner/teacher; CSRF token handling; error states.
- Keep all strings in `apps/web/src/i18n/en.ts`; no hardcoded copy in components.

**B2: class UI**
- Learner: join by code, class list, attempts summary.
- Teacher: create class, copy join code, class list, report table grouped by learner/algorithm/event,
  CSV download, empty/loading/error states.

**C1 (parallel): contract + security tests**
- API contract tests with Fastify `inject` for every route: success, validation, unauthorized,
  forbidden, CSRF missing, rate-limit headers.
- Auth tests: session expiry, OAuth state mismatch, password hashing, role escalation.
- Migration test: apply to empty Postgres, insert/select, rollback.
- E2E skeleton for register → class join (Playwright) + axe on auth and dashboard pages.

### M4 acceptance
- `docker compose up` not required yet, but local API + Postgres works from a clean clone.
- All M4 routes covered; 401/403/422 behavior exact; CSV opens cleanly.
- Misconception report counts equal SQL expected counts; no LLM call anywhere.
- Web dashboard works keyboard-only; axe has zero serious issues on M4 screens.
- Gate 1: contract tests + E2E auth/class flow green.

---

## 4. M5 — Guardrailed Socratic tutor

Goal: LLM only rephrases a trace predicate or template hint; every reply is filtered; fallback always
available; no learner PII reaches the provider.

### Ordered tasks

**C1 (first): provider + prompts + filter**
- `apps/api/src/llm/provider.ts` interface:
  ```ts
  type TutorInput = { predicate: string; level: "question"|"pointer"|"answer";
    attemptCount: number; algorithm: string };
  interface TutorProvider { rephrase(input: TutorInput): Promise<string>; }
  ```
- Mock provider for tests; one real provider chosen by `LLM_PROVIDER`; never import a provider SDK
  into `packages/core`.
- Timeout `LLM_TIMEOUT_MS` (default 2500), 2 retries with jitter, per-user rate limit, circuit breaker.
- Prompts in `apps/api/src/llm/prompts/v1.ts` (or `prompts/v1/*.md`), versioned; system prompt
  forbids stating trace facts beyond the predicate and forbids the answer below the threshold.
- `TutorService`: regenerate/validate trace; build template via `renderPredicate`/`buildHintLadder`;
  call provider; run `filterTutorReply` with `{ answerAllowed, fallback }`; return template fallback.
- Adversarial tests: mock replies that swap indices, change values, name the wrong node, leak
  "the answer is", contradict the trace; all must fall back.

**A1: route + persistence + limits**
- `POST /tutor/hint` authenticated; zod body; validate algorithm/input/seq against core; validate
  attempt log shape and cap length; rate limit per user; no email/name sent to provider.
- Response includes `source`, `promptVersion`, `filtered`, `filterReason`.
- Structured log entry: requestId, userId hash, algorithm, seq, promptVersion, source, filtered.
  Never log the raw predicate if it can contain learner input? Predicates contain values; okay, but
  log at debug only.
- Feature flag `TUTOR_ENABLED=false` returns template-only with 200.

**B1: hint UI**
- Side hint ladder: question → pointer → answer; answer only after `N=3` failed attempts for that seq.
- "Why / Why not" panel gets a "Rephrase" action; show `source` ("template" or "AI paraphrase") and
  a retry/fallback state. Never show unvalidated text.
- Keyboard accessible, aria-live, loading/error states, no layout shift.

### M5 acceptance
- Mock adversarial suite proves no leak/contradiction reaches the UI; fallback is the template.
- Provider timeout/retry/rate-limit tests pass; response always has a hint.
- Prompt version is in every response and log; changing prompts requires a version bump.
- No learner PII in provider requests (test with a fixture containing email/name).
- Gate 2: adversarial filter suite + tutor E2E green.

---

## 5. M6 — Study mode + metrics

Goal: feature-flagged three-arm study with consent, pre/post/delayed tests, pseudonymous logging,
export, and separate metrics reports.

### Ordered tasks

**A1: schema + randomization**
- Migrations: `study_consents`, `study_assignments`, `study_events` (Appendix A).
- `STUDY_MODE` gate. Consent required before assignment.
- 3-arm block randomization (block size 6, 2 per arm) seeded by `STUDY_SALT`; assignment immutable.
- `GET /study/assignment` returns arm + test schedule; `POST /study/test` accepts phase
  (`pre|post|delayed`) and answers; delayed only after `delayedDueAt`.

**A2: data lifecycle + export**
- `GET /study/export?format=json|csv` for teachers/researchers; pseudonymous `study_id` only.
- `GET /me/export` full personal export; `DELETE /me` cascades users → classes? (teacher-owned
  classes need policy: transfer or block; document).
- Retention job/config `RETENTION_DAYS`; purge or anonymize `study_events`; document.

**B1: study UI**
- Consent screen (versioned text, grant/revoke); arm-specific experience:
  text explanation / passive animation / predict + bug-hunt; pre-test, post-test, delayed-test
  screens; progress and completion; flag off = no study UI.
- Never show arm label to learner; show what the arm does, not the hypothesis.

**C1: metrics + benchmark**
- `scripts/benchmark.ts`: trace fidelity, validator latency, corruption rejection rate by kind;
  outputs JSON + Markdown; runs in CI as artifact.
- Metrics definitions:
  - **Trace-Fidelity** = `1 - mismatchedFrames / shownFrames`, logged per rendered frame with
    `traceHash`, `seq`, `stateHash`; target 100%.
  - **Corruption rejection rate** = rejected / total per kind and algorithm; target 100%.
  - **Learning effects** = pre/post/delayed scores per arm, reported separately; never mixed with
    fidelity or rejection.
- Export analysis notebook/script (plain TypeScript or Python) over anonymized CSV; no LLM judge.

### M6 acceptance
- Flag off: no study routes/UI visible and no extra events.
- Assignment is balanced and reproducible from `STUDY_SALT`; repeated calls return the same arm.
- Export contains only `study_id` + event payloads; PII scan test.
- GDPR delete removes user, sessions, memberships, attempts, study rows; export is complete.
- Gate 3: privacy review + randomization/export tests green.

---

## 6. M7 — Hardening, accessibility, performance, security, CI, Docker

Goal: production-grade release: WCAG 2.2 AA, performance budgets, security headers, observability,
CI, Docker.

### Ordered tasks

**A1: infrastructure**
- Multi-stage Dockerfiles: web (build → nginx static), api (build → non-root node), Postgres.
- `docker-compose.yml`: web, api, db; healthchecks; env file; migrations on api start; volumes.
- Security: helmet, CSP (script/style self; no inline except nonce/hash), CORS allowlist, CSRF,
  rate limits, cookie flags, body limits, SQL via Drizzle, secret validation.
- Observability: pino structured logs, request IDs, `/healthz` `/readyz`, error tracking adapter,
  counters for trace validations / tutor fallbacks / rate-limit hits.

**B1: accessibility + i18n + mobile**
- WCAG 2.2 AA: keyboard-only full flow, visible focus, no focus traps, aria-live step announcements,
  reduced motion, colour-blind-safe states (shape/label, not colour alone), contrast, target sizes.
- Playwright + axe on every screen; zero serious/critical.
- i18n: all strings in `i18n/en.ts`; `lang` attribute; pseudo-locale smoke test; no concatenated
  sentences that block translation.
- Mobile layout audit at 360px, 768px, 1280px.

**B2: performance**
- Validator in a Web Worker; 500-event trace < 50ms; UI stays responsive.
- LCP < 2s on a mid-tier profile; 60fps interaction; no layout shift on step change.
- Bundle budget; code-split modes if needed; no algorithm logic in UI.

**C1: CI + quality gates**
- GitHub Actions: install (corepack + pnpm), lint (ESLint), typecheck, unit + property tests,
  build, API contract tests with Postgres service, Playwright E2E + axe, dependency audit.
- Cache pnpm store; upload benchmark + test artifacts; fail on serious axe, type errors, red tests.
- `pnpm audit --prod` policy; pin actions by SHA; Dependabot/renovate config.
- Add red-team trace suite to CI; no escapes.

### M7 acceptance
- From a clean clone: `docker compose up` → web + api + db healthy; migrations applied.
- CI green on the release branch; all test categories pass.
- axe zero serious/critical on all screens; keyboard E2E passes.
- LCP and validator budgets met; benchmark artifacts published.
- Gate 4: release checklist signed by all three.

---

## 7. Master sequence (who does what, in order)

| Step | A (Platform) | B (Web) | C (AI/Quality) | Gate |
|---|---|---|---|---|
| 0 | Fastify skeleton, schemas, DB schema | API types + mocks, route shell | Contract test skeleton, CI proposal | Gate 0 |
| 1 | M4 auth + sessions + OAuth | M4 auth UI | Auth/contract tests | — |
| 2 | M4 classes + attempts | M4 class UI | Class/attempt tests | — |
| 3 | M4 report + CSV | M4 dashboard | E2E auth/class + axe | Gate 1 |
| 4 | M5 route + limits | M5 hint ladder + rephrase UI | M5 provider + prompts + adversarial filter | Gate 2 |
| 5 | M6 schema + randomization | M6 study UI | M6 metrics + benchmark | — |
| 6 | M6 export + retention + GDPR | M6 study flow polish | M6 privacy/export tests | Gate 3 |
| 7 | M7 Docker + security + logging | M7 a11y + i18n + perf | M7 CI + E2E + audit | Gate 4 |
| 8 | all: integration bug bash, release | all | all | Release |

Parallel rule: steps in the same row can run concurrently; a step can start only after its row's gate
and the frozen interface. A blocks B on API shapes; C blocks B on tutor response shapes; B blocks C
on E2E selectors (agree `data-testid` names at Gate 0).

---

## 8. Branch, PR, and review protocol

- Branches: `a/m4-auth`, `b/m4-dashboard`, `c/m4-tests`, etc. One milestone per branch family.
- PRs: ≤ 400 changed lines where possible; include tests; no red CI; one reviewer from another track.
- Integration branch `integration/m4`, merged to `main` only at gates.
- Database migrations: A authors, C reviews, B never edits.
- API schema change: update `apps/api/src/schemas`, `apps/web/src/types/api.ts`, contract tests in
  the same PR; A+C review, B notified.
- Prompt change: version bump + adversarial suite update; C authors, A reviews route impact.
- Definition of done per milestone: tests + typecheck + build + relevant E2E/axe; no TODO without an
  issue; no dead code; no `any`; strings in i18n.

---

## 9. Test matrix (minimum)

| Layer | Tool | Must cover |
|---|---|---|
| Core/algos | Vitest + fast-check | schema, reducer immutability, validator, corruptions, grader, filter, metrics |
| API unit | Vitest + Fastify inject | auth, roles, CSRF, classes, attempts, reports, tutor, study, privacy |
| Contract | Vitest + zod/OpenAPI | request/response shapes, error envelope, status codes |
| E2E | Playwright | learner flow, teacher flow, study flow, tutor fallback, bug-hunt |
| A11y | Playwright + axe | every screen, keyboard-only, reduced motion, contrast |
| Perf | Benchmark + Lighthouse/Playwright | LCP < 2s, 500-event validation < 50ms, 60fps |
| Security | Tests + audit | CSRF, session, OAuth state, rate limit, SQL/XSS, headers, secrets |
| Data | SQL tests | report counts, randomization balance, export PII, GDPR delete, retention |

---

## 10. Risks and mitigations

| Risk | Mitigation |
|---|---|
| A/B drift on API shapes | Gate 0 schemas; contract tests; typed client generated or hand-checked |
| LLM leaks or contradicts | Server-side filter + template fallback; adversarial suite; no raw display |
| Study contamination | Immutable arm assignment at consent; no arm label in UI; block randomization |
| PII in LLM/logs | Only pseudonymous `study_id` and attempt log; PII scan test; log redaction |
| Report numbers disputed | SQL-tested classroom report; metrics definitions in Appendix C; no LLM judge |
| Docker/CI drift | Infra as code; compose healthchecks; CI from clean clone; pinned actions |
| Scope creep | One milestone at a time; no extra algorithms until M7 is signed |

---

## Appendix A — DB schema (freeze names)

```sql
users(id uuid pk, email text/citext unique, password_hash text null, role text check in
  ('learner','teacher'), created_at, updated_at)
oauth_accounts(provider text, provider_account_id text, user_id uuid fk, pk(provider, provider_account_id))
sessions(id text pk, user_id uuid fk, expires_at, created_at)
classes(id uuid pk, teacher_id uuid fk users, name text, join_code text unique, created_at)
class_members(class_id uuid fk, learner_id uuid fk, joined_at, pk(class_id, learner_id))
attempt_events(id uuid pk, learner_id uuid fk, class_id uuid null, algorithm text, trace_hash text,
  mode text, seq int, event_type text, chosen jsonb, correct bool, latency_ms int,
  client_attempt_id text, created_at,
  unique(learner_id, client_attempt_id))
study_consents(user_id uuid pk fk, version text, granted_at, revoked_at null)
study_assignments(user_id uuid pk fk, study_id uuid unique, arm text check in
  ('text','passive','predict_bughunt'), assigned_at, pre_test_at, post_test_at,
  delayed_due_at, completed_at null)
study_events(id uuid pk, study_id uuid fk, type text, payload jsonb, created_at)
```

Indexes: `classes(join_code)`, `attempt_events(learner_id, algorithm, created_at)`,
`attempt_events(class_id, algorithm, seq)`, `sessions(expires_at)`, `study_events(study_id, created_at)`.
Cascade user delete through sessions/memberships/attempts/study rows; teacher class policy documented.

---

## Appendix B — Environment

```text
NODE_ENV, PORT, APP_ORIGIN
DATABASE_URL
SESSION_SECRET, COOKIE_SECURE
OAUTH_GITHUB_CLIENT_ID, OAUTH_GITHUB_CLIENT_SECRET,
OAUTH_GOOGLE_CLIENT_ID, OAUTH_GOOGLE_CLIENT_SECRET
ALLOW_TEACHER_SIGNUP
TUTOR_ENABLED, LLM_PROVIDER, LLM_API_KEY, LLM_MODEL, LLM_TIMEOUT_MS, LLM_MAX_RETRIES
STUDY_MODE, STUDY_SALT, STUDY_DELAYED_DAYS
RETENTION_DAYS
RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS
LOG_LEVEL, ERROR_TRACKING_DSN
```

Validate with zod at boot; fail fast in production.

---

## Appendix C — Metric definitions

- **Trace-Fidelity**: percentage of displayed frames whose state hash equals the replayed state hash.
  Computed client-side per frame and logged; target 100.
- **Corruption rejection rate**: rejected corrupted traces / total corrupted traces, per algorithm
  and corruption kind; measured by the benchmark, not by learners.
- **Learning effects**: pre/post/delayed score per arm; reported separately with n, mean, CI; no LLM
  grading and no mixing with fidelity/rejection.
- **Misconception**: any event where `correct=false`, grouped by algorithm, event type, and seq.
- **Tutor fallback rate**: filtered/rejected provider replies / provider replies; target monitored,
  not optimized at the cost of correctness.

---

## Appendix D — Study mode mechanics

1. Consent version recorded; no assignment before consent.
2. Block randomization (6, two per arm) seeded by `STUDY_SALT` + block index.
3. Pre-test before arm exposure; post-test immediately; delayed test at `+STUDY_DELAYED_DAYS`.
4. `study_events` types: `consent`, `assignment`, `arm_exposed`, `prediction`, `bug_hunt`,
   `simulate`, `pre_test`, `post_test`, `delayed_test`, `export`.
5. Export includes `study_id` only; codebook maps event types to readable labels; no email.
6. Delete/export endpoints honor the same pseudonym; retention job purges/anonymizes per config.
