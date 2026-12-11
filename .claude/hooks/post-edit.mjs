// PostToolUse (Edit|Write). Exit 2 => stderr is shown to Claude so it can self-correct.
import { readFileSync, existsSync } from 'node:fs';
import { scanFile } from './slop-scan.mjs';

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }
const p = input?.tool_input?.file_path;
if (!p || !existsSync(p)) process.exit(0);

const findings = scanFile(p);
if (findings.length) {
  console.error('TraceViz design/architecture check failed for the file you just edited:\n' + findings.slice(0, 12).join('\n') + '\nFix these before continuing.');
  process.exit(2);
}
process.exit(0);
