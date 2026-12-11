"""Systems templates render through the shared FramePlan.

The scheduler, paging and B+ tree scenes must produce stable draw ops for both
the Pillow and Manim backends (the latter consumes the same plan).
"""

from __future__ import annotations

import pytest

from renderer.plan import build_frame_plan
from renderer.schemas import CinemaScript


@pytest.mark.parametrize("template", ["Scheduler", "Paging", "BTree", "Transactions"])
def test_systems_scene_produces_elements(make_script, template):
    script = CinemaScript.model_validate(make_script(template, frame_count=2))
    plan = build_frame_plan(script)
    assert plan.frame_count >= 2
    assert plan.frames[0].elements, f"{template} produced no elements"
    ids = {element.id for element in plan.frames[0].elements}
    if template == "Scheduler":
        assert any(element_id.startswith("sched:") for element_id in ids)
    elif template == "Paging":
        assert any(element_id.startswith("paging:") for element_id in ids)
    elif template == "BTree":
        assert any(element_id.startswith("btree:") for element_id in ids)
    else:
        assert any(element_id.startswith("txn:") for element_id in ids)


def test_scheduler_gantt_bar_is_drawn(make_script):
    script = CinemaScript.model_validate(make_script("Scheduler", frame_count=1))
    plan = build_frame_plan(script)
    labels = [element.text for element in plan.frames[0].elements]
    assert "CPU timeline" in labels
    assert any(text and text.startswith("P") for text in labels)
