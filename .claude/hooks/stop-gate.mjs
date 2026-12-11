// Stop hook. Blocks finishing once if files changed on this branch violate banned patterns.
// stop_hook_active guard prevents an infinite loop.
import { readFileSync } from 'node:fs';
import { scanChanged } from './slop-scan.mjs';

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { /* ignore */ }
if (input.stop_hook_active) process.exit(0);

const findings = scanChanged();
if (findings.length) {
  console.error('Cannot finish yet. Violations in files changed on this branch:\n' + findings.slice(0, 20).join('\n'));
  process.exit(2);
}
process.exit(0);
