# Claude Code setup — TraceViz

> Verified against the official Claude Code docs on **2026-11-29**.
> Syntax changes between releases: check `/help`, `/status`, and the links below before assuming.

TraceViz's correctness lives in the trace, not the visuals. This setup mirrors that:

- the contract is written down before code,
- the person who writes the simulator does not write its tests,
- the adversarial reviewer and the visual reviewer are read-only,
- hooks enforce the two things that are easiest to fake: green tests and visual discipline.

---

## 1. Research: what Claude Code actually supports

| Building block | Documented behavior | Use in TraceViz |
|---|---|---|
| **CLAUDE.md** | Loaded into context every session | Golden rules, layer boundaries, VTA lockstep, definition of done |
| **Subagents** `.claude/agents/*.md` | Own context, own prompt, restricted tools | One specialist per layer |
| **`isolation: worktree`** | Subagent gets a temporary git worktree; branches from the **default branch**, not the parent HEAD | Parallel agents editing disjoint directories never collide |
| **Skills** `.claude/skills/<name>/SKILL.md` | On-demand Markdown workflows; `$ARGUMENTS`, `allowed-tools`, supporting files | `/add-simulator`, `/vta-compat-check`, `/trace-debug`, `/design-check` |
| **Hooks** `.claude/settings.json` | Event → matcher group → handler; exit `2` is the blocking/policy code | Auto-test after Python edits; anti-slop guard; refuse to stop on red tests |
| **MCP** `.mcp.json` | Project-scoped stdio servers; approval prompt on first interactive use | Playwright for `design-reviewer` screenshots |
| **Permissions** `allow` / `ask` / `deny` | Rules merge across settings files; `deny` wins | Pre-approve tests/git reads; ask before commit/push/`rm -rf`; block reading `.env` |
| **Headless** `claude -p` | One-shot non-interactive run | CI-style trace/tamper checks |
| **Plan mode** | Read-only exploration before edits | Phase 0 contract work |

Sources: [memory](https://code.claude.com/docs/en/memory) · [subagents](https://code.claude.com/docs/en/sub-agents) ·
[skills](https://code.claude.com/docs/en/skills) · [hooks](https://code.claude.com/docs/en/hooks) ·
[MCP](https://code.claude.com/docs/en/mcp) · [settings](https://code.claude.com/docs/en/settings) ·
[permissions](https://code.claude.com/docs/en/permissions) · [worktrees](https://code.claude.com/docs/en/worktrees) ·
[headless](https://code.claude.com/docs/en/headless)

### Syntax facts that matter here

**Subagents**
- Only `name` and `description` are required.
- `tools` is a comma-separated string or a YAML list. **Omitting it inherits the available tool pool.**
  `disallowedTools` removes tools after that.
- `model` accepts `sonnet`, `opus`, `haiku`, `fable`, a full model ID, or `inherit`.
  These files use `inherit`: in this environment the `sonnet`/`haiku` aliases resolved to models
  that returned 404. On a normal Anthropic login you can switch builders to `sonnet`/`opus`.
- `isolation: worktree` is valid. The worktree **branches from the default branch**, so commit this
  setup before spawning worktree agents (see §8).

**Hooks**
- Shape: `event → [ { matcher, hooks: [ handler ] } ]`. `Stop` takes no matcher.
- Exit `0` = success; exit `2` = blocking/policy error; any other exit = non-blocking error.
- `PostToolUse` exit `2` sends **stderr to Claude** (the tool already ran).
- `Stop` exit `2` **prevents Claude from stopping** and continues the turn. `stop_hook_active`
  on stdin prevents a loop; our script checks it.
- `timeout` is in **seconds**.
- `${CLAUDE_PROJECT_DIR}` is exported; it stays pointed at the main checkout even when `cwd`
  follows Claude into a worktree. Our scripts also read the hook's `cwd`/file path, so they test
  the worktree they are actually in.
- Exec form (`"command": "python", "args": [...]`) avoids shell quoting problems on Windows.

**Skills**
- Directory name (or frontmatter `name`) is the command.
- `allowed-tools` takes a space- or comma-separated string; it **grants** permission for the turn.
- `$ARGUMENTS`, `$0`, `$1`, and `${CLAUDE_SKILL_DIR}` are substituted.
- Extra files in the skill directory are supported.

**MCP**
- `.mcp.json` at the project root is project scope. Project servers prompt for approval in
  interactive sessions; `claude mcp reset-project-choices` resets it.

**Permissions**
- `.claude/settings.json` is shared and committed. `.claude/settings.local.json` is personal;
  Claude Code usually keeps it out of git automatically.

---

## 2. File map

```text
CLAUDE.md                        # always-on context
.mcp.json                        # Playwright MCP (optional, prompts on first use)
docs/
  vta-spec.md                    # existing contract — source of truth
  DESIGN.md                      # visual contract (new)
  claude-setup.md                # this file
.claude/
  settings.json                  # permissions + hooks
  agents/
    sim-author.md                # deterministic simulators
    validator-tester.md          # tests from the spec only
    vta-guardian.md              # schema/models/reducer/versioning
    animation-builder.md         # RSL + Manim primitives
    api-builder.md               # FastAPI service
    web-ui.md                    # trace viewer / playback
    red-team.md                  # read-only adversarial validation
    design-reviewer.md           # read-only visual QA
  skills/
    add-simulator/SKILL.md
    vta-compat-check/SKILL.md
    trace-debug/SKILL.md
    design-check/SKILL.md
  hooks/
    session_context.py           # SessionStart: branch + dirty-state reminder
    post_edit_test.py            # PostToolUse: pytest after Python edits
    guard_style.py               # PostToolUse: anti-slop check for apps/web
    stop_tests.py                # Stop: refuse to finish on red tests
  scripts/
    vta_check.py                 # schema -> Pydantic -> replay -> final_state
```

---

## 3. Agent roster

| Agent | Owns | Use when | Tools | Isolation |
|---|---|---|---|---|
| `sim-author` | `packages/simulators/**`, fixtures | Adding/fixing an algorithm | Read, Edit, Write, Bash, Glob, Grep | worktree |
| `validator-tester` | `tests/**` | After simulator or contract changes | Read, Edit, Write, Bash, Glob, Grep | worktree |
| `vta-guardian` | `docs/vta-spec.md`, `packages/vta/**` | Event catalogue or trace-shape change | Read, Edit, Write, Bash, Glob, Grep | worktree |
| `animation-builder` | `packages/rsl/**`, `packages/renderers/**` | Primitives, recipes, Manim | Read, Edit, Write, Bash, Glob, Grep | worktree |
| `api-builder` | `apps/api/**` | Endpoints, services, request validation | Read, Edit, Write, Bash, Glob, Grep | worktree |
| `web-ui` | `apps/web/**` | Viewer, playback, inspector | Read, Edit, Write, Bash, Glob, Grep | worktree |
| `red-team` | nothing (read-only) | After trace/validator changes | Read, Grep, Glob, Bash | none |
| `design-reviewer` | nothing (read-only) | After UI changes | all (writes disabled) | none |

**Why `validator-tester` is separate:** a model that writes both the simulator and its tests grades
its own homework. It reads `docs/vta-spec.md`, not `packages/simulators`.

**Why `red-team` and `design-reviewer` are read-only:** a reviewer that can edit can "fix" the
evidence. `red-team` attacks the trace; `design-reviewer` looks at screenshots, not source.

**Known gap the roster exposes:** VTA v1.0 has no B-tree `split_node` / key-promotion event and no
LRU page `load` / `evict` event. The README's first two concepts therefore need a catalogue change
through `vta-guardian` before `sim-author` can build them honestly.

---

## 4. Skills

| Skill | What it does |
|---|---|
| `/add-simulator [algorithm] [domain]` | Gate on catalogue coverage, write the simulator, derive `final_state` by replay, add a fixture, hand tests to `validator-tester` |
| `/vta-compat-check [event]` | Verifies spec/schema/model/reducer/versioning/exports/tests move together; four empty-diff checks |
| `/trace-debug <trace.json> [seq]` | Walks schema → Pydantic → replay → `final_state`; binary-searches the first bad event |
| `/design-check [screen]` | Runs the `docs/DESIGN.md` pass/fail checklist on the web app |

`/trace-debug` and `/vta-compat-check` use `.claude/scripts/vta_check.py`, which is also usable
directly and in CI.

---

## 5. Hooks

| Event | Matcher | Script | Behavior | Disable |
|---|---|---|---|---|
| `SessionStart` | `startup\|resume\|clear` | `session_context.py` | Injects branch, dirty files, and a warning if `.claude`/contract docs are uncommitted | — |
| `PostToolUse` | `Edit\|Write\|MultiEdit\|NotebookEdit` | `post_edit_test.py` | Runs `pytest -q --maxfail=1` after Python edits; exit 2 feeds failures to Claude | `TRACEVIZ_SKIP_HOOK_TESTS=1` |
| `PostToolUse` | same | `guard_style.py` | Fails on gradient, glassmorphism, glow shadow, emoji icon under `apps/web/` | — |
| `Stop` | none | `stop_tests.py` | Refuses to stop while `pytest` is red; `stop_hook_active` prevents loops | `TRACEVIZ_SKIP_HOOK_TESTS=1` |

The current suite runs in well under a second, so the post-edit hook is cheap. If it grows, narrow
`targets` in `post_edit_test.py` rather than dropping the feedback.

---

## 6. Permissions and MCP

- **Allowed without asking:** `python`, `python -m pytest`, `pytest`, read-only `git` commands,
  `git worktree`, `npm run`, `npm test`, `npx`.
- **Asks first:** `git commit`, `git push`, `rm -rf`.
- **Denied:** reading `./.env` (secrets stay out of context; `.env.example` is readable).
- Personal overrides belong in `.claude/settings.local.json`.

Playwright is configured in `.mcp.json`:

```json
{ "mcpServers": { "playwright": { "command": "npx", "args": ["-y", "@playwright/mcp@latest"] } } }
```

First interactive use prompts for approval. If you do not want it, delete `.mcp.json`;
`design-reviewer` falls back to `npx playwright screenshot` via Bash.

---

## 7. Operating notes

- **Commit this setup before using worktree agents.** Worktrees branch from the default branch.
  Uncommitted `.claude/`, `CLAUDE.md`, or `docs/` files will not exist in the worktree.
- **One directory per parallel agent.** The safe split is:
  `sim-author → packages/simulators`, `validator-tester → tests`, `vta-guardian → packages/vta`,
  `animation-builder → packages/rsl + packages/renderers`, `api-builder → apps/api`,
  `web-ui → apps/web`.
- **Worktree output is isolated.** Review it (`git worktree list`) and merge it deliberately;
  do not assume a subagent's changes are already in your checkout.
- **The spec is the contract.** If two agents disagree, the one citing `docs/vta-spec.md` wins.
  If the spec is silent, stop — do not let each agent invent a compatible-looking answer.
- **Do not let an agent both implement and approve.** Run `red-team` and `design-reviewer` after
  the builders, never as part of the same edit loop.
- **Token discipline.** Read-only passes (`red-team`, `design-reviewer`) should not load the whole
  repo. Builders get the files they own. If you switch `model: inherit` to explicit models, use
  Sonnet for building and a smaller model for read-only sweeps.

---

## 8. Worktrees on Windows

- The repo is a git repo, so `isolation: worktree` works. Claude Code can remove a worktree if the
  subagent made no changes.
- A worktree is a full checkout. Do not run two agents that both edit `pyproject.toml` or
  `package.json`; merge those by hand.
- Our hooks resolve the project root from the edited file path or the hook's `cwd`, so a worktree
  runs its own tests instead of silently testing `main`.
- Use `git worktree list` to see what exists. If a worktree is stale, remove it with
  `git worktree remove <path>` (add `--force` only after checking for unmerged changes).

---

## 9. Phase plan

**Phase 0 — commit the scaffold**
Commit `.claude/`, `CLAUDE.md`, `docs/DESIGN.md`, `docs/claude-setup.md`, `.mcp.json`, and the
`hypothesis` dev dependency. Worktree agents cannot see them otherwise.

**Phase 1 — contract gap (single agent, no parallel writers)**
Run `vta-guardian` for the B-tree/LRU events the current catalogue cannot express.
Then `validator-tester` for the new event payloads. Do not start simulators until this lands.

**Phase 2 — parallel builders (disjoint directories)**
`sim-author` (bubble sort, binary search, BFS — all expressible in v1.0), `validator-tester`
(property + corruption suites), `animation-builder` (primitive manifest + coverage test).

**Phase 3 — merge and attack**
Merge the worktrees, then run `red-team`. Zero escapes or go back. A passing simulator suite is not
the same as a trace a student cannot be lied to by.

**Phase 4 — API**
`api-builder` serves raw traces for preview; LLM/Manim endpoints stay off the step-through path.

**Phase 5 — web and design**
`web-ui` builds the viewer. `design-reviewer` and `/design-check` run last.

**Phase 6 — headless**
```bash
claude -p "Run python -m pytest -q and .claude/scripts/vta_check.py on every tests/fixtures/*.json. Report only failures, with file:line."
```

### Kickoff prompt

```text
Read CLAUDE.md, docs/vta-spec.md, and docs/claude-setup.md first.

Phase 1: use vta-guardian to extend the VTA catalogue for B-tree split/promotion and
LRU load/evict. Additive if possible; stop and report if a version bump is required.

Phase 2, parallel, each in its own worktree and only in its own directory:
- sim-author: bubble_sort, binary_search, bfs + fixtures
- validator-tester: property tests and the corruption suite from the spec only
- animation-builder: primitive manifest + 1:1 coverage test (no new drawing code per algorithm)

Merge, then run red-team. Stop and report any spec ambiguity instead of guessing.
```

---

## 10. Cautions

| Risk | Handle |
|---|---|
| Parallel agents drift | The spec is the contract; require agents to cite it. Stop on silence. |
| Merge conflicts | One directory per agent; merge `pyproject.toml`/`package.json` by hand. |
| Agents grade their own work | `validator-tester` reads the spec, not the implementation. `red-team` is read-only. |
| Worktree branch base | Commit setup and any shared interface before spawning. |
| Hook loops | `stop_hook_active` is checked; `TRACEVIZ_SKIP_HOOK_TESTS=1` is the escape hatch. |
| Hook noise while mid-refactor | Temporarily set `TRACEVIZ_SKIP_HOOK_TESTS=1`; do not delete the hook. |
| Model aliases 404 | Agents use `model: inherit`; switch to explicit models only if they resolve. |
| Reviewer "passes" by reading code | `design-reviewer` must see screenshots; `SKIP` if the app will not start. |
| Overclaiming | Done means: tests green, `vta_check` green on fixtures, red-team zero escapes. |

---

## 11. Verify the setup

```bash
# from the repo root
python -m pytest -q                                       # root suite (tests/)
python -m pytest apps/api/tests -q                        # after API tests exist
python .claude/scripts/vta_check.py tests/fixtures/*.json   # after fixtures exist
python -m py_compile .claude/hooks/*.py .claude/scripts/vta_check.py
```

Inside Claude Code:

```text
/status      # confirms which settings files loaded
/agents      # shows the eight project agents
/hooks       # shows the hook configuration
/help        # command list for this version
```

`claude doctor` reports settings entries that failed to load or were skipped.

---

## 12. Deliberate non-goals

- The VTA contract itself was not changed; the missing B-tree/LRU events are reported, not invented.
- No frontend framework was chosen. `apps/web` is still an empty scaffold; `web-ui` must stop and
  ask before scaffolding.
- No CI workflow was committed. Phase 6 gives the `claude -p` command to add when wanted.
- Agent teams were not configured. The roster and worktrees cover the current scale; teams are an
  optional upgrade for a much larger parallel phase.
