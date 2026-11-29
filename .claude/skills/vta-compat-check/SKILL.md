---
name: vta-compat-check
description: Verify a VTA contract change stays consistent across spec, JSON Schema, Pydantic models, reducer, versioning, exports, and tests.
argument-hint: "[files or event name]"
allowed-tools: Read Edit Write Bash Glob Grep
---

Check the VTA contract after a change. Focus: **$ARGUMENTS** (or the current diff if omitted).

## 1. Lockstep audit

Confirm all seven move together:

| # | File | Check |
|---|---|---|
| 1 | `docs/vta-spec.md` | Event row + payload fields + semantics |
| 2 | `packages/vta/schema/vta_v1.json` | `$defs` payload, event `enum`, `allOf` branch |
| 3 | `packages/vta/models.py` | Payload model + event class + discriminated union |
| 4 | `packages/vta/reducer.py` | `_reduce_*` + `_REDUCERS` entry |
| 5 | `packages/vta/versioning.py` | Version list/schema map if version changed |
| 6 | `packages/vta/__init__.py` | Public exports |
| 7 | `tests/` | Contract/property/corruption coverage |

Run these comparisons:

```bash
python - <<'PY'
import sys
sys.path.insert(0, "packages")
from typing import get_args
from vta.models import VTAEvent
from vta.reducer import _REDUCERS
from vta.versioning import load_vta_schema

schema_types = set(load_vta_schema()["$defs"]["event"]["properties"]["type"]["enum"])
union = get_args(VTAEvent)[0]
model_types = {
    get_args(cls.model_fields["type"].annotation)[0] for cls in get_args(union)
}
print("schema-only:", schema_types - model_types)
print("model-only :", model_types - schema_types)
print("reducer-only:", set(_REDUCERS) - schema_types)
print("missing reducer:", schema_types - set(_REDUCERS))
PY
```

All four lines must be empty.

## 2. Version decision

- Additive (optional field, new event type) → stays `1.0`, documented as additive.
- Breaking (rename/retype/new required field/changed semantics) → new `vta_v2.json`, add `"2.0"`
  to `SUPPORTED_VTA_VERSIONS`, keep 1.0 loadable and tested.
- Never edit a released schema in place for a breaking change.

## 3. Round-trip proof

```bash
python -m pytest -q
python .claude/scripts/vta_check.py tests/fixtures/*.json
```

Every existing fixture must still pass. If an old trace no longer validates, that is a breaking
change — say so explicitly.

## 4. Report

State: additive or breaking, version decision, the four empty-diff results, fixtures checked, and
which tests `validator-tester` must add or update.
