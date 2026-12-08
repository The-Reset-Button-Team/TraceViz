/**
 * Page replacement reference programs. The only policy-specific line is the
 * victim selection; access, fault and load stay identical.
 */

import type { ProgramEntry } from "../../types";

function source(lines: readonly string[]): string {
  return lines.join("\n");
}

function program(
  id: string,
  title: string,
  aliases: readonly string[],
  victim: string,
  note: string,
): ProgramEntry {
  return {
    id,
    title,
    aliases,
    tags: [
      "os",
      "operating systems",
      "memory",
      "paging",
      "page replacement",
      id.replace("page_", ""),
    ],
    source: source([
      "for i from 0 to ref_count()-1 do",
      "  let hit = access(i)",
      "  if hit == 0 then",
      "    fault()",
      `    let frame = ${victim}()`,
      "    load(frame, page_at(i))",
      "  end",
      "end",
    ]),
    notes: {
      2: "Reference the next page in the string.",
      3: "A miss needs a fault and a load.",
      5: note,
      6: "Load the page into the chosen frame.",
    },
  };
}

export const pagingPrograms: readonly ProgramEntry[] = [
  program(
    "page_fifo",
    "Page Replacement: FIFO",
    ["fifo", "page fifo", "first in first out", "page replacement"],
    "victim_fifo",
    "Choose the frame that was loaded earliest.",
  ),
  program(
    "page_lru",
    "Page Replacement: LRU",
    ["lru", "page lru", "least recently used", "page replacement"],
    "victim_lru",
    "Choose the frame that was used least recently.",
  ),
  program(
    "page_optimal",
    "Page Replacement: Optimal",
    ["optimal", "belady", "page optimal", "page replacement"],
    "victim_optimal",
    "Choose the frame whose page is needed farthest in the future.",
  ),
];
