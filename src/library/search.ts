/**
 * Offline fuzzy search over shipped programs and pack summaries.
 *
 * No network, no LLM. Titles, aliases, tags, and ids are matched with a small
 * token-aware edit-distance score so common typos and aliases still resolve.
 * Results are one of: `program`, `pack` (a known structure), or `none`.
 */

import type { PackStatus } from "../packs/types";
import { PACKS, allPackSummaries } from "../packs/registry";

export type ProgramMatch = {
  kind: "program";
  packId: string;
  programId: string;
  title: string;
  score: number;
};

export type PackMatch = {
  kind: "pack";
  packId: string;
  title: string;
  status: PackStatus;
  score: number;
};

export type SearchMatch = ProgramMatch | PackMatch;

export type NoMatch = {
  kind: "none";
  query: string;
  closest: SearchMatch | null;
};

export type SearchResult = SearchMatch | NoMatch;

const MATCH_THRESHOLD = 0.6;
const CLOSEST_THRESHOLD = 0.35;
const TOKEN_THRESHOLD = 0.75;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function compact(text: string): string {
  return normalize(text).replace(/ /g, "");
}

function tokens(text: string): string[] {
  const normalized = normalize(text);
  return normalized.length === 0 ? [] : normalized.split(" ");
}

/** Optimal-string-alignment distance (adjacent transpositions count once). */
function editDistance(left: string, right: string): number {
  const rows = left.length;
  const cols = right.length;
  if (rows === 0) {
    return cols;
  }
  if (cols === 0) {
    return rows;
  }
  const width = cols + 1;
  const table = new Int32Array((rows + 1) * width);
  for (let row = 0; row <= rows; row += 1) {
    table[row * width] = row;
  }
  for (let col = 0; col <= cols; col += 1) {
    table[col] = col;
  }
  for (let row = 1; row <= rows; row += 1) {
    for (let col = 1; col <= cols; col += 1) {
      const cost = left[row - 1] === right[col - 1] ? 0 : 1;
      const deletion = (table[(row - 1) * width + col] ?? 0) + 1;
      const insertion = (table[row * width + (col - 1)] ?? 0) + 1;
      const substitution =
        (table[(row - 1) * width + (col - 1)] ?? 0) + cost;
      let best = Math.min(deletion, insertion, substitution);
      if (
        row > 1 &&
        col > 1 &&
        left[row - 1] === right[col - 2] &&
        left[row - 2] === right[col - 1]
      ) {
        best = Math.min(best, (table[(row - 2) * width + (col - 2)] ?? 0) + 1);
      }
      table[row * width + col] = best;
    }
  }
  return table[rows * width + cols] ?? Math.max(rows, cols);
}

function tokenSimilarity(queryToken: string, targetToken: string): number {
  if (queryToken === targetToken) {
    return 1;
  }
  if (queryToken.length < 3 || targetToken.length < 3) {
    return 0;
  }
  const longest = Math.max(queryToken.length, targetToken.length);
  const distance = editDistance(queryToken, targetToken);
  const allowance = longest >= 8 ? 2 : longest >= 4 ? 1 : 0;
  if (distance > allowance) {
    return 0;
  }
  return Math.max(0, 1 - distance / longest);
}

function tokenScore(
  queryTokens: readonly string[],
  targetTokens: readonly string[],
): number {
  if (queryTokens.length === 0 || targetTokens.length === 0) {
    return 0;
  }
  const used = new Set<number>();
  let matched = 0;
  let sum = 0;
  for (const queryToken of queryTokens) {
    let best = 0;
    let bestIndex = -1;
    for (let index = 0; index < targetTokens.length; index += 1) {
      if (used.has(index)) {
        continue;
      }
      const targetToken = targetTokens[index];
      if (targetToken === undefined) {
        continue;
      }
      const similarity = tokenSimilarity(queryToken, targetToken);
      if (similarity > best) {
        best = similarity;
        bestIndex = index;
      }
    }
    if (best >= TOKEN_THRESHOLD && bestIndex >= 0) {
      used.add(bestIndex);
      matched += 1;
      sum += best;
    }
  }
  if (matched === 0) {
    return 0;
  }
  const coverage = matched / queryTokens.length;
  if (coverage < 0.5) {
    return 0;
  }
  const average = sum / matched;
  const precision = matched / targetTokens.length;
  return 0.5 + 0.35 * coverage * average + 0.15 * precision;
}

function scoreTarget(
  queryNormalized: string,
  queryCompact: string,
  queryTokens: readonly string[],
  target: string,
): number {
  const targetNormalized = normalize(target);
  if (targetNormalized.length === 0) {
    return 0;
  }
  if (queryNormalized === targetNormalized) {
    return 1;
  }
  const targetCompact = compact(target);
  if (queryCompact === targetCompact) {
    return 0.98;
  }
  let best = 0;
  if (
    queryNormalized.length >= 3 &&
    targetNormalized.includes(queryNormalized)
  ) {
    best = Math.max(best, 0.9);
  }
  if (
    targetNormalized.length >= 3 &&
    queryNormalized.includes(targetNormalized)
  ) {
    best = Math.max(best, 0.85);
  }
  const longest = Math.max(queryCompact.length, targetCompact.length);
  if (longest > 0) {
    const distance = editDistance(queryCompact, targetCompact);
    const allowance = longest >= 10 ? 2 : longest >= 5 ? 1 : 0;
    if (distance <= allowance) {
      best = Math.max(best, 0.82 - (distance / longest) * 0.2);
    }
  }
  return Math.max(best, tokenScore(queryTokens, tokens(targetNormalized)));
}

type CandidateTarget = {
  text: string;
  /** Titles/aliases outrank tags; ids are a fallback. */
  weight: number;
};

type ProgramCandidate = {
  kind: "program";
  packId: string;
  programId: string;
  title: string;
  targets: readonly CandidateTarget[];
  score: number;
};

type PackCandidate = {
  kind: "pack";
  packId: string;
  title: string;
  status: PackStatus;
  targets: readonly CandidateTarget[];
  score: number;
};

type Candidate = ProgramCandidate | PackCandidate;

function scoreCandidate(
  candidate: Candidate,
  queryNormalized: string,
  queryCompact: string,
  queryTokens: readonly string[],
): number {
  let best = 0;
  for (const target of candidate.targets) {
    const score =
      target.weight *
      scoreTarget(queryNormalized, queryCompact, queryTokens, target.text);
    best = Math.max(best, score);
  }
  return best;
}

function tagged(text: string, weight: number): CandidateTarget {
  return { text, weight };
}

function candidates(): Candidate[] {
  const programCandidates: ProgramCandidate[] = [];
  for (const pack of PACKS) {
    for (const program of pack.programs) {
      programCandidates.push({
        kind: "program",
        packId: pack.id,
        programId: program.id,
        title: program.title,
        targets: [
          tagged(program.title, 1),
          tagged(program.id, 0.9),
          ...program.aliases.map((alias) => tagged(alias, 1)),
          ...program.tags.map((tag) => tagged(tag, 0.9)),
        ],
        score: 0,
      });
    }
  }
  const packCandidates: PackCandidate[] = allPackSummaries().map(
    (summary) => ({
      kind: "pack",
      packId: summary.id,
      title: summary.title,
      status: summary.status,
      targets: [
        tagged(summary.title, 1),
        tagged(summary.id, 0.95),
        ...summary.tags.map((tag) => tagged(tag, 1)),
      ],
      score: 0,
    }),
  );
  return [...programCandidates, ...packCandidates];
}

function compareCandidates(left: Candidate, right: Candidate): number {
  if (right.score !== left.score) {
    return right.score - left.score;
  }
  if (left.kind !== right.kind) {
    return left.kind === "program" ? -1 : 1;
  }
  if (left.packId !== right.packId) {
    return left.packId.localeCompare(right.packId);
  }
  const leftId = left.kind === "program" ? left.programId : "";
  const rightId = right.kind === "program" ? right.programId : "";
  return leftId.localeCompare(rightId);
}

function rank(query: string): Candidate[] {
  const queryNormalized = normalize(query);
  const queryCompact = compact(query);
  const queryTokens = tokens(queryNormalized);
  const ranked = candidates();
  for (const candidate of ranked) {
    candidate.score = scoreCandidate(
      candidate,
      queryNormalized,
      queryCompact,
      queryTokens,
    );
  }
  ranked.sort(compareCandidates);
  return ranked;
}

function toMatch(candidate: Candidate): SearchMatch {
  if (candidate.kind === "program") {
    return {
      kind: "program",
      packId: candidate.packId,
      programId: candidate.programId,
      title: candidate.title,
      score: candidate.score,
    };
  }
  return {
    kind: "pack",
    packId: candidate.packId,
    title: candidate.title,
    status: candidate.status,
    score: candidate.score,
  };
}

/**
 * Best single match for the welcome page. `none` is honest: it never invents a
 * program. `closest` is only filled when a weak match exists.
 */
export function search(query: string): SearchResult {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    return { kind: "none", query: trimmed, closest: null };
  }
  const ranked = rank(trimmed);
  const top = ranked[0];
  if (top === undefined || top.score < MATCH_THRESHOLD) {
    const closest =
      top !== undefined && top.score >= CLOSEST_THRESHOLD
        ? toMatch(top)
        : null;
    return { kind: "none", query: trimmed, closest };
  }
  return toMatch(top);
}

/** All matches above the threshold, best first. */
export function searchAll(query: string): SearchMatch[] {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    return [];
  }
  return rank(trimmed)
    .filter((candidate) => candidate.score >= MATCH_THRESHOLD)
    .map(toMatch);
}
