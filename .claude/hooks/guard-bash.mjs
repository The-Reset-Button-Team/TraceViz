// PreToolUse (Bash). Blocks destructive or publishing commands. Exit 2 => blocked, stderr returned to Claude.
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }
const cmd = String(input?.tool_input?.command ?? '');

const BLOCK = [
  [/\bgit\s+push\b/i, 'git push is blocked. The user pushes manually.'],
  [/\bgit\s+reset\s+--hard\b/i, 'git reset --hard is blocked.'],
  [/\bgit\s+clean\s+-[a-z]*f/i, 'git clean -f is blocked.'],
  [/\bgit\s+checkout\s+--\s+\./i, 'Discarding all working changes is blocked.'],
  [/\bgit\s+branch\s+-D\b/i, 'Force-deleting branches is blocked.'],
  [/\bgit\b[^\n]*--force/i, 'git force flags are blocked.'],
  [/\brm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\.\s*$|\*)/i, 'Recursive delete of broad paths is blocked.'],
  [/Remove-Item\b[^\n]*-Recurse[^\n]*-Force|Remove-Item\b[^\n]*-Force[^\n]*-Recurse/i, 'Recursive forced delete is blocked.'],
  [/\b(del|rmdir|rd)\b[^\n]*\/s\b/i, 'Recursive delete is blocked.'],
  [/(^|[\s\/\\'"])\.env(\.[\w-]+)?(\s|$|['"])/i, 'Touching .env files is blocked.'],
];

// Never commit or merge on main/master.
if (/\bgit\s+(commit|merge|rebase|cherry-pick)\b/i.test(cmd)) {
  let branch = '';
  try { branch = execSync('git rev-parse --abbrev-ref HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* ignore */ }
  if (branch === 'main' || branch === 'master') {
    console.error('Blocked by TraceViz guard: do not commit or merge on ' + branch + '. Work on feat/fork-and-break.');
    process.exit(2);
  }
}

for (const [re, msg] of BLOCK) {
  if (re.test(cmd)) {
    console.error(`Blocked by TraceViz guard: ${msg}\nIf this is truly needed, ask the user to run it.`);
    process.exit(2);
  }
}
process.exit(0);
