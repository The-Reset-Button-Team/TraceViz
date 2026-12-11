import { describe, expect, it } from "vitest";
import { search, searchAll } from "./search";

function expectProgram(query: string, packId: string, programId: string): void {
  const result = search(query);
  expect(result.kind).toBe("program");
  if (result.kind === "program") {
    expect(result.packId).toBe(packId);
    expect(result.programId).toBe(programId);
  }
}

describe("library search", () => {
  it("matches an exact algorithm title", () => {
    expectProgram("Merge Sort", "arrays", "merge_sort");
  });

  it("matches concatenated names", () => {
    expectProgram("mergesort", "arrays", "merge_sort");
    expectProgram("bubblesort", "arrays", "bubble_sort");
    expectProgram("binarysearch", "arrays", "binary_search");
  });

  it("tolerates typos", () => {
    expectProgram("buble sort", "arrays", "bubble_sort");
    expectProgram("binary serach", "arrays", "binary_search");
    expectProgram("depth first serach", "graph", "graph_dfs");
  });

  it("matches linked-list aliases and abbreviations", () => {
    expectProgram("reverse a linked list", "linked_list", "linked_list_reverse");
    expectProgram("ll reverse", "linked_list", "linked_list_reverse");
    expectProgram("reverse linked list", "linked_list", "linked_list_reverse");
    expectProgram("find the middle node", "linked_list", "linked_list_find_middle");
  });

  it("returns a pack when the query names a structure", () => {
    const result = search("linked list");
    expect(result.kind).toBe("pack");
    if (result.kind === "pack") {
      expect(result.packId).toBe("linked_list");
      expect(result.status).toBe("ready");
    }
  });

  it("returns stack and queue programs", () => {
    expectProgram("stack", "stack_queue", "stack_push_pop");
    expectProgram("queue", "stack_queue", "queue_enqueue_dequeue");
  });

  it("returns graph searches", () => {
    expectProgram("bfs", "graph", "graph_bfs");
    expectProgram("dfs", "graph", "graph_dfs");
  });

  it("returns soon packs as disabled packs", () => {
    const heap = search("heap");
    expect(heap.kind).toBe("pack");
    if (heap.kind === "pack") {
      expect(heap.packId).toBe("trees");
      expect(heap.status).toBe("soon");
    }

  });

  it("returns the new DBMS and OS topics as ready", () => {
    expectProgram("btree search", "btree", "btree_search");
    expectProgram("btree insert", "btree", "btree_insert");
    expectProgram("fcfs", "os_scheduling", "os_fcfs");
    expectProgram("page lru", "page_replacement", "page_lru");
    expectProgram("lost update", "concurrency", "txn_lost_update");
  });

  it("returns none for an unsupported topic", () => {
    const result = search("protein folding");
    expect(result.kind).toBe("none");
    if (result.kind === "none") {
      expect(result.closest).toBeNull();
    }
  });

  it("returns none for an empty query", () => {
    expect(search("   ")).toEqual({
      kind: "none",
      query: "",
      closest: null,
    });
  });

  it("ranks multiple matches best first", () => {
    const matches = searchAll("sort");
    expect(matches.length).toBeGreaterThan(1);
    expect(matches[0]).toBeDefined();
    for (let index = 1; index < matches.length; index += 1) {
      const previous = matches[index - 1];
      const current = matches[index];
      if (previous !== undefined && current !== undefined) {
        expect(previous.score).toBeGreaterThanOrEqual(current.score);
      }
    }
    expect(matches.every((match) => match.score >= 0.6)).toBe(true);
  });
});
