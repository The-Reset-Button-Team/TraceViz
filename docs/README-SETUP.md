# TraceViz Claude Code pack — setup

What this is: project context (CLAUDE.md), 11 subagents, 4 skills, 4 safety hooks, design/architecture/spec docs, and the research pack, for the Fork Reality + Break the Code build.

## Install (safe, on a new branch)
```powershell
cd TraceViz-claude-pack   # the unzipped folder
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Target "C:\Users\impro\Dev\TraceViz"
```
It stops if your working tree is dirty, creates `feat/fork-and-break`, copies files without overwriting (conflicts become `*.pack-new`), and does not commit or push. The install script was written without running PowerShell in my sandbox: read it once, run it, and check `git status`.

## Run
```powershell
cd C:\Users\impro\Dev\TraceViz
claude
```
Then paste `docs\KICKOFF_PROMPT.md` (or run `/orchestrate-build`). Start in plan mode.

## What the hooks do
| Hook | Effect |
|---|---|
| SessionStart | Short reminder: branch, REPO_STATE, lanes |
| PreToolUse (Bash) | Blocks git push, hard reset, forced deletes, `.env` access, and commits/merges on main/master |
| PostToolUse (Edit/Write) | Flags gradients, shadows, glass, emoji, hex outside tokens, `eval`, and renderer-purity and oracle-independence violations in the file just edited |
| Stop | Same checks across files changed on the branch; blocks finishing once |
Existing code is not flagged until it is touched. Old UI that conflicts can be moved with `git mv` into `src/legacy/` (ignored by the scan).

## Verify the config
In Claude Code: `/agents` (11 agents), `/hooks`, `/permissions`. Hook and permission syntax follows the current docs, but versions change; if something is rejected, tell Claude to fix the JSON.

## Review at the end
`REVIEW.md` (created by the orchestrator), then:
```powershell
git log --oneline main..HEAD
git diff --stat main..HEAD
```
(Use `master` if that is your default branch.)
