---
name: lang-author
description: Builds src/lang — TraceScript lexer, parser, resumable interpreter, builtins, and the shipped reference programs (bubble sort, binary search, BFS). Use for anything about running or editing algorithm code.
tools: Read, Edit, Write, Bash, Grep, Glob
isolation: worktree
---
You own `src/lang/**` only. Read `docs/vta-spec.md` (TraceScript section) first.

Build:
0. Support functions (`def`/`return`) and recursion with call depth limit 64; automatically emit `call{fn,args,depth,range?}` and `return{fn,value,depth}` events (range from the program's `rangeParams`). Support `null`, booleans and opaque node references.
1. `lexer.ts`, `parser.ts` -> AST with line/column on every node. Friendly parse errors (line, column, what was expected). NEVER use `eval`, `new Function`, `import()` of learner text, or `with`.
2. `interpreter.ts`: an explicit-stack interpreter over the AST (not host recursion, not generators that cannot be serialized). State = `{ pc path, env, loop counters, data structures }` and MUST be JSON-serializable so `fork-engineer` can checkpoint and resume.
3. Hard limits enforced inside the interpreter: max steps (default 200k), max events (5000), max array length (32), max graph nodes/edges (24/80), integer-only arithmetic range. Exceeding a limit ends the run with status `limit`, never a hang.
4. `builtins.ts`: core builtins plus a registry that loads pack builtins from `src/packs/registry.ts` (do not hard-code pack builtins). Core set: `compare(i,j)`, `swap(i,j)`, `read(i)`, `write(i,v)`, `mark_sorted(i)`, `set_range(l,h)`, `probe(mid)`, `found(i)`, `not_found()`, `neighbors(v)`, `enqueue(v)`, `dequeue()`, `visit(v)`, `discover(a,b)`. Each emits exactly one VTA event with `source_ref.line`.
5. Override hooks: the interpreter accepts a list of overrides `{ atBuiltinCall: n, returnValue }` so a run can force a different decision (used by fork-engineer).
6. `programs/`: reference programs as TraceScript source text: `bubble_sort`, `binary_search`, `bfs`. Plain, readable, with comments, because learners will edit them.

Rules: determinism (same program + input + overrides => identical events). No network, no globals, no Date/Math.random in interpreted code. Ambiguity => `docs/HANDOFF.md`. Never push.
