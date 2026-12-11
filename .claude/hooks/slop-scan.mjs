// Shared scanner. Pure Node, no dependencies. Used by post-edit.mjs and stop-gate.mjs.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, sep } from 'node:path';
import { execSync } from 'node:child_process';

const SCAN_EXT = new Set(['.ts', '.tsx', '.css', '.svg', '.html']);

const RULES = [
  { id: 'gradient', re: /(linear|radial|conic)-gradient|\bbg-gradient|\bfrom-[a-z]+-\d{2,3}\b.*\bto-[a-z]+-\d{2,3}\b/i, msg: 'Gradients are banned (docs/DESIGN.md).' },
  { id: 'glass', re: /backdrop-filter|backdrop-blur/i, msg: 'Glassmorphism is banned.' },
  { id: 'shadow', re: /\b(box-shadow|text-shadow|drop-shadow)\b|\bshadow-(sm|md|lg|xl|2xl)\b/i, msg: 'Shadows/glow are banned; use 1px hairline rules.' },
  { id: 'emoji', re: /\p{Extended_Pictographic}/u, msg: 'Emoji in UI source is banned.' },
  { id: 'confetti', re: /confetti|sparkle/i, msg: 'Decorative celebration effects are banned.' },
  { id: 'eval', re: /\beval\s*\(|\bnew\s+Function\s*\(|\bFunction\s*\(\s*['"`]/, msg: 'eval / new Function are banned: learner code is data (CLAUDE.md 3b).' },
  { id: 'default-purple', re: /\b(bg|text|border|from|to|via|ring)-(purple|violet|indigo|fuchsia)-\d{2,3}\b/i, msg: 'Default purple/indigo palette is banned.' },
];

function norm(p) { return p.split(sep).join('/'); }

export function scanFile(path) {
  const p = norm(path);
  const ext = extname(p).toLowerCase();
  if (!SCAN_EXT.has(ext)) return [];
  const inSrc = /(^|\/)src\//.test(p);
  if (!inSrc) return [];
  if (/\.(test|spec)\.[tj]sx?$/.test(p) || /\/tests?\//.test(p)) return [];
  if (/(^|\/)src\/legacy\//.test(p)) return [];
  let text;
  try { text = readFileSync(path, 'utf8'); } catch { return []; }
  const findings = [];
  const lines = text.split(/\r?\n/);
  const isTokens = /(^|\/)tokens\.[a-z]+$/i.test(p);
  // Calm Glass is an approved chrome layer: tokens own the raw values and
  // glass.css is the one file allowed to use blur, soft shadows and gradients.
  const isGlassLayer = isTokens || /(^|\/)glass\.css$/i.test(p);
  const inRender = /(^|\/)src\/render\//.test(p);
  const isOracle = /(^|\/)src\/(packs\/[^/]+\/oracle|vta\/oracles?)(\.|\/)/.test(p);

  lines.forEach((line, i) => {
    for (const r of RULES) {
      if (isGlassLayer && (r.id === 'gradient' || r.id === 'glass' || r.id === 'shadow')) continue;
      if (r.re.test(line)) findings.push(`${p}:${i + 1} [${r.id}] ${r.msg}`);
    }
    if (!isTokens && /#[0-9a-fA-F]{3,8}\b/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) {
      findings.push(`${p}:${i + 1} [hardcoded-colour] Colours must come from src/app/tokens.* (semantic tokens only).`);
    }
    if (isOracle && /from\s+['"][^'"]*\/lang(\/[^'"]*)?['"]/.test(line)) {
      findings.push(`${p}:${i + 1} [oracle-independence] Oracles must not import src/lang (CLAUDE.md 7b).`);
    }
    if (inRender && /from\s+['"][^'"]*\/(lang|fork|learn)(\/[^'"]*)?['"]/.test(line)) {
      findings.push(`${p}:${i + 1} [renderer-purity] src/render must not import from lang/fork/learn (CLAUDE.md rule 3).`);
    }
  });
  return findings;
}

export function scanTree(root = 'src') {
  const out = [];
  const walk = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir); } catch { return; }
    for (const e of entries) {
      if (e === 'node_modules' || e.startsWith('.')) continue;
      const full = join(dir, e);
      let st; try { st = statSync(full); } catch { continue; }
      if (st.isDirectory()) walk(full); else out.push(...scanFile(full));
    }
  };
  walk(root);
  return out;
}

// Scan only files this branch has changed or added (so pre-existing code is not flagged until it is touched).
export function changedFiles() {
  const run = (c) => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split(/\r?\n/).filter(Boolean); } catch { return null; } };
  let base = null;
  for (const b of ['main', 'master']) {
    const r = run(`git merge-base HEAD ${b}`);
    if (r && r[0]) { base = r[0]; break; }
  }
  const tracked = base ? (run(`git diff --name-only ${base}`) ?? []) : (run('git diff --name-only HEAD') ?? []);
  const untracked = run('git ls-files --others --exclude-standard') ?? [];
  return [...new Set([...tracked, ...untracked])];
}

export function scanChanged() {
  const out = [];
  for (const f of changedFiles()) out.push(...scanFile(f));
  return out;
}
