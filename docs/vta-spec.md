# VTA v1.2 + TraceScript + Run Tree + Topic Packs — MVP contract

Status: the contract for all agents. If ambiguous, write the question in `docs/HANDOFF.md` and take the stricter reading.
Note: the example trace in the original project report is illustrative and internally inconsistent. Do not copy it.

## 1. Concepts
- **Program**: TraceScript source text (reference programs ship; learners edit copies).
- **Run**: one execution of a program on an input with optional overrides. Immutable. Produces events.
- **Run tree**: runs linked by `parent = { runId, seq }`. Forks never mutate parents.
- **Baseline lane**: the reference program run on the same input (after any data edit). **Challenger lane**: the run the learner changed.
- **Trust labels**: `Reference` (shipped program, passes oracle on fuzz) · `Passes checks (N inputs)` (learner code) · `Fails: <reason> @ step k` · `Error: <message>` · `Stopped: step limit`. Labels are never upgraded. "Passes checks" is evidence on N random inputs, not a proof.

## 2. Types
```ts
type Algo = 'bubble_sort' | 'binary_search' | 'bfs';
type Run = {
  id: string;                       // hash of canonical {program, input, overrides}
  algo: Algo;
  program: string;                  // TraceScript source
  input: Input;
  overrides: Override[];
  parent?: { runId: string; seq: number };
  events: TraceEvent[];
  initial_state: State; final_state: State;
  status: 'completed' | 'error' | 'limit';
  failure?: Failure;                // from validator postconditions/invariants
  summary: { event_count: number; steps: number };
};
type Override =
  | { kind: 'data'; atSeq: number; index: number; value: number }          // change one array value
  | { kind: 'decision'; atBuiltinCall: number; returnValue: number | boolean }; // force a builtin result
type Failure = { code: string; seq?: number; expected?: unknown; actual?: unknown; message: string };
type TraceEvent = { seq: number; event_id: string; type: EventType; payload: Record<string, unknown>; source_ref?: { line: number } };
```

## 3. Event catalogue
| Type | Payload | Meaning |
|---|---|---|
| `compare` | `i, j, left, right, result:-1\|0\|1` | emitted by `compare(i,j)` |
| `swap` | `i, j, before:[a,b], after:[b,a]` | emitted by `swap(i,j)` |
| `read` / `write` | `index, value` / `index, old_value, new_value` | low-level access |
| `mark_sorted` | `index` | position finalized |
| `set_range` | `low, high` | binary search window |
| `probe` | `mid, value, target, result:-1\|0\|1` | emitted by `probe(mid)` |
| `found` / `not_found` | `index` / `{}` | search result |
| `enqueue` / `dequeue` / `visit` | `node` | BFS queue operations |
| `discover` | `from, to` | edge examined |
| `checkpoint` | `snapshot_id` | every K=50 events |
Unknown types are rejected. Events carry semantics only: no coordinates, colours, HTML or code.

## 4. TraceScript (language)
Small, readable, `end`-terminated blocks. Values: integers, `true`/`false`, `null`, and opaque node references (linked structures). Functions and recursion are supported (call depth limit 64). No strings or objects.
```
program   := stmt*
stmt      := "def" id "(" params? ")" stmt* "end"
           | "return" expr?
           | "let" id "=" expr
           | id "=" expr
           | id "[" expr "]" "=" expr
           | "for" id "from" expr ("to" | "down" "to") expr "do" stmt* "end"
           | "while" expr "do" stmt* "end"
           | "if" expr "then" stmt* ("else" stmt*)? "end"
           | call
expr      := integers, ids, id "[" expr "]", call, "+ - * / %", "< <= > >= == !=", "and or not", parentheses
call      := builtin "(" args ")"
```
Predeclared: `arr`, `n`, `target` (search), `graph`/`start` (BFS). Builtins (each emits exactly one event with `source_ref.line`): `compare(i,j)` returns -1/0/1 · `swap(i,j)` · `read(i)` · `write(i,v)` · `mark_sorted(i)` · `set_range(l,h)` · `probe(mid)` returns -1/0/1 · `found(i)` · `not_found()` · `neighbors(v)` · `enqueue(v)` · `dequeue()` · `visit(v)` · `discover(a,b)`.
Reference program (bubble sort):
```
for end from n-1 down to 1 do
  for i from 0 to end-1 do
    if compare(i, i+1) > 0 then
      swap(i, i+1)
    end
  end
end
```
Reference program (merge sort, recursion):
```
def mergeSort(lo, hi)
  if hi - lo <= 1 then return end
  let mid = (lo + hi) / 2
  mergeSort(lo, mid)
  mergeSort(mid, hi)
  merge(lo, mid, hi)
end
```
**Interpreter requirements:** own lexer/parser, never `eval`/`new Function`; explicit-stack so state is JSON-serializable; deterministic; limits: steps 200 000, events 5 000, call depth 64, array ≤ 32, graph ≤ 24 nodes / 80 edges, linked list ≤ 32 nodes, division by zero => `error`. The interpreter emits `call` / `return` events automatically (call stack for the UI). Exceeding a limit ends the run with status `limit`.

## 5. Validation stages (first failure reported)
1. **schema** · 2. **sequence** (contiguous seq, counts) · 3. **replay** (reducer reproduces states; payload pre-states match) · 4. **invariants** (bubble: multiset preserved, `compare` only on adjacent pair in the reference; binary search: window monotone; bfs: dequeue is queue head, each node enqueued once) · 5. **postconditions via oracles** (sorted+permutation; binary search correct or truly empty; BFS dist equals reference) · 6. **limits**.
Invariants in stage 4 that only hold for the *reference* algorithm (for example "adjacent pair only") apply to the Reference label, not to learner code; learner code is judged by stages 1-3, 5, 6 so different-but-correct algorithms can pass.
Report: `{ ok, stage, seq?, code, expected?, actual?, message }`.

## 6. Forks
- **Data fork** at seq k: take the nearest checkpoint <= k, apply the data edit, resume. Equals a fresh run on the edited input from that point.
- **Decision fork**: override result of builtin call n; resume from nearest checkpoint before it.
- **Code fork**: new program text; restart from step 0; compare against baseline.
- Max 4 live branches; oldest non-pinned branch pruned. Parents are never mutated.
- **Divergence**: `firstDivergence(a, b)` = first seq where event type or payload differs; null if identical.
- **Check run**: learner code is run on N=50 seeded random inputs through the validator; result is `passes(N)` or the first (shrunk) failing input.

## 7. Failure explanations
Templates only, from `{code, seq, expected, actual}`. Example: "Step 31: the array is no longer a permutation of the input. Your edit dropped a value." No LLM in the MVP.

## 8. Determinism and hashing
Canonical JSON (sorted keys, no whitespace). Same program + input + overrides => same run id and same events.

## 9. Learner action records
`{ runId, kind: 'predict'|'fork'|'code', predicted, actual, correct, ms }`. Predictions graded from the run; no LLM judge.


## 10. Topic Packs (v1.2)
A **pack** is the unit of a new subject. The engine (interpreter, validator, fork tree, renderer) stays generic; a pack supplies data and one oracle.
```ts
type Pack = {
  id: 'arrays' | 'linked_list' | 'stack_queue' | 'graph' | string;
  title: string;
  template: 'ArrayRow' | 'LinkedList' | 'StackQueue' | 'Graph' | 'Scheduler' | 'Paging' | 'BTree' | 'Transactions';  // renderer layout id, not code
  inputSchema: Schema; generateInput(seed: number): Input;        // for fuzz and checks
  initState(input: Input): State;
  builtins: BuiltinSpec[];     // { name, arity, eventType, compute(state,args) => { payload, returnValue } }  (read-only on state)
                               // eventType may be null: a pure query that emits no event.
  reducers: Record<EventType, (state: State, e: TraceEvent) => State>;   // single source of truth for state
  oracle(input: Input, run: Run): OracleResult;                    // MUST NOT import src/lang
  programs: ProgramEntry[];    // { id, title, aliases[], tags[], source, notes: Record<line, string>, rangeParams?: [string,string] }
};
```
Rules: builtins never mutate state; state changes only through reducers applied to emitted events (replay = truth). Verification is **per oracle class** (sorting, searching, traversal/shortest path, list/stack/queue ADT model), not per algorithm: any program on the pack is judged by the pack's oracle.

### Packs in scope
| Pack | Structure | New events | Oracle checks |
|---|---|---|---|
| arrays | integer array | compare, swap, read, write, mark_sorted, set_range, probe, found, not_found | sorted + permutation; search result correct |
| linked_list | nodes `{id,value,next}` + `head` | `alloc{node,value}`, `set_next{node,to\|null}`, `set_head{node\|null}`, `read_next{node,to\|null}`, `read_value{node,value}` | traversal from head equals the model (plain array replay of the intended operation); no cycles; **no lost nodes** (every alloc'd, still-intended node reachable) |
| stack_queue | list-backed | `push`, `pop`, `enqueue`, `dequeue` | LIFO/FIFO order equals plain model |
| graph | nodes/edges | enqueue, dequeue, visit, discover | BFS/DFS visit rules; distances equal reference |
| os_scheduling | process table + ready queue + Gantt | enqueue/dequeue, write (tick), visit (finish), found (choose) | policy reference: Gantt, completion order, finish time |
| page_replacement | frames + reference string | read (access), not_found (fault), found (victim), write (load) | FIFO/LRU/Optimal reference: frames, fault count, evictions |
| btree | ordered B+ tree nodes | read (visit), compare, probe (child), write (insert) | tree invariants, leaf key set, search/insert result |
| concurrency | shared variables + two transactions | checkpoint (begin/focus), read/write, enqueue/dequeue (lock), visit (commit) | conflict graph, serializability, lock discipline, final values |
Builtins for linked_list: `newNode(v)`, `next(n)`, `value(n)`, `setNext(n,m)`, `setHead(n)`, `head()`; `null` is a literal.
Example (reverse a singly linked list):
```
let prev = null
let cur = head()
while cur != null do
  let nxt = next(cur)
  setNext(cur, prev)
  prev = cur
  cur = nxt
end
setHead(prev)
```
Break-the-Code payoff: deleting `let nxt = next(cur)` yields "Step N: nodes 3 and 4 are now unreachable."

### Not-yet packs (shown disabled on the welcome page)
generic trees (BST, heap) remain soon; OS scheduling, page replacement, B+ tree and concurrency are shipped. Each new subject needs its own oracle before being enabled. Never fake them.

## 11. Narration (one line per step)
`src/narration`: a template per event type, filled from the event payload, plus optional per-program-line notes with `{placeholders}` bound to payload fields.
- Output: one sentence, e.g. "Compare a[1]=4 with a[5]=8: 4 <= 8, so take a[i]."
- Numbers come only from the trace. **Lint rule:** notes (including any AI-drafted ones) may not contain literal digits; only placeholders. A violating note is rejected and the template is used.
- Rendered as a one-line bar under the canvas, synced to the current step, and announced via `aria-live="polite"`.

## 12. Library and welcome-page matching
`src/library`: `search(query) => Match[]` over program/pack `title`, `aliases`, `tags` (fuzzy, offline, no LLM). Result kind: `program` (open it, label `Reference`), `pack` (structure known, algorithm not shipped), `none`.
`src/draft`: `draftProgram(request) => Promise<DraftResult>` is a stub returning `{ status: 'unavailable' }` in the MVP. Future contract: a server proxy returns schema-validated JSON `{ pack, title, source, notes }` (program text only); it runs in the sandbox, the pack oracle checks 50 seeded inputs, and the label is `AI-drafted · Passes checks (N inputs)`. It is never `Reference`. A human-reviewed promotion path moves good drafts into the library.

## 13. Merge-sort view requirements (call events)
`call{fn,args,depth,range?}` / `return{fn,value,depth}` drive: call-stack strip, range brackets over the array (from `rangeParams`), and a merge-buffer row. The renderer reads these events only; it does not compute ranges.
