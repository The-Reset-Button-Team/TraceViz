// SessionStart: stdout is added to context. Keep it short.
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

let branch = 'unknown';
try { branch = execSync('git rev-parse --abbrev-ref HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* not a git repo yet */ }

const lines = [
  `TraceViz session. Branch: ${branch}.`,
  existsSync('docs/REPO_STATE.md') ? 'docs/REPO_STATE.md exists: read it before editing.' : 'docs/REPO_STATE.md missing: run the repo audit first (see /orchestrate-build Phase 0).',
  existsSync('docs/HANDOFF.md') ? 'docs/HANDOFF.md has open items: read it.' : '',
  branch === 'main' || branch === 'master' ? 'WARNING: you are on ' + branch + '. Switch to feat/fork-and-break before any change.' : '',
  'Read CLAUDE.md prime directives. Stay in your lane. Never push.',
].filter(Boolean);
console.log(lines.join('\n'));
