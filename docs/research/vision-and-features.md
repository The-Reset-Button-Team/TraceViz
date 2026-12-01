# Vision and features

**Vision:** a workbench where you change an algorithm's world and see exactly where reality splits.
**Promise:** every run is a branch in a tree; every branch is judged by independent oracles; failures are explained at the exact step.

## What changed (and why)
| Earlier plan | Now | Reason |
|---|---|---|
| Verified animation viewer | Workbench with branching runs | Evidence says viewing alone does not give lasting learning (#6, #13); learners must change things (#14, #20) |
| Hand-coded simulators | TraceScript programs + small interpreter | Learners can only edit code if code is data |
| Predict popups, Bug-Hunt, Be-the-Computer, tutor | One pre-fork prediction line (#15) | Limited but impactful; Break the Code subsumes Bug-Hunt |

## The two signature features
| Feature | What the learner does | Engagement level (#14, #20) | Evidence base |
|---|---|---|---|
| **Fork Reality** | Change a value or flip a decision at any step; a second timeline branches and diverges live | changing / constructive | #13, #14, #15, #18 |
| **Break the Code** | Edit a line of the algorithm; see where and why it fails against the reference run | constructing | #21 (mixed), #22, #17 |

## Supporting elements (kept small)
Two-lane view (baseline vs challenger), divergence marker, one-sentence failure explanation (templates), trust labels (`Reference`, `Passes checks (N)`, `Fails`, `Error`, `Stopped`), first-run guide.

## Explicitly out of scope for MVP
LLM-drafted programs (interface stubbed), accounts, backend, video export, trees/OS/DBMS packs (shown as "soon").

## Topics beyond arrays (Topic Packs)
New subjects are added as packs: structure + builtins + reducers + one oracle + programs. Verification is per oracle class (sorting, searching, traversal, list/stack/queue model), not per algorithm. Free-text topics outside the library are a later, LLM-assisted phase: drafted programs are data, sandboxed, oracle-gated, and labelled `AI-drafted · Passes checks (N inputs)`, never `Reference`.
