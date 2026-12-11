from __future__ import annotations

from renderer.plan import build_frame_plan
from renderer.recipes import ease, motion_for, recipe_for
from renderer.schemas import CinemaScript
from renderer.timing import frames_to_ms, schedule, step_windows


def test_fixed_30fps_integer_frames(make_script):
    script = make_script(frame_count=4)
    timing = schedule(script["frames"])
    assert timing.frame_count == 12  # 4 × 100 ms at 30 fps
    assert timing.duration_ms == frames_to_ms(12)
    assert [frame.index for frame in timing.frames] == list(range(12))
    assert timing.frames[0].ts_ms == 0


def test_gaps_are_folded_and_frames_are_contiguous(make_script):
    script = make_script(frame_count=2)
    script["frames"][0]["durationMs"] = 10
    script["frames"][1]["startMs"] = 20
    script["frames"][1]["durationMs"] = 10
    timing = schedule(script["frames"])
    indices = [frame.index for frame in timing.frames]
    assert indices == list(range(timing.frame_count))
    assert timing.frame_count == 2  # each sub-frame step is forced to one frame
    windows = step_windows(script["frames"])
    assert windows[0].start_frame == 0
    assert windows[1].start_frame >= windows[0].end_frame


def test_empty_script_gets_a_one_second_blank(make_script):
    script = make_script()
    script["frames"] = []
    timing = schedule([])
    assert timing.frame_count == 30
    assert timing.duration_ms == 1000
    plan = build_frame_plan(CinemaScript.model_validate(script))
    assert plan.frame_count == 30
    assert plan.frames[0].step_index == -1


def test_plan_is_deterministic_for_every_template(make_script):
    for template in ("ArrayRow", "LinkedList", "StackQueue", "Graph"):
        script = CinemaScript.model_validate(make_script(template=template))
        first = build_frame_plan(script)
        second = build_frame_plan(script)
        assert first.frame_count == second.frame_count
        assert len(first.frames) == len(second.frames)
        for left, right in zip(first.frames, second.frames):
            assert left.ts_ms == right.ts_ms
            assert [element.id for element in left.elements] == [
                element.id for element in right.elements
            ]
            assert [(e.x, e.y) for e in left.elements] == [
                (e.x, e.y) for e in right.elements
            ]


def test_recipes_only_produce_transform_and_opacity():
    for kind in ("none", "lift", "arc", "pulse", "fade", "shift", "reassign"):
        params = recipe_for(None)
        params = type(params)(
            kind=kind,
            duration_ms=params.duration_ms,
            easing=params.easing,
            lift_px=params.lift_px,
            arc_amplitude=params.arc_amplitude,
            shift_px=params.shift_px,
            pulse_from=params.pulse_from,
            fade_from=params.fade_from,
        )
        for progress in (0.0, 0.25, 0.5, 0.75, 1.0):
            motion = motion_for(params, progress)
            assert 0.0 <= motion.opacity <= 1.05
            assert motion.scale > 0
            assert abs(motion.dx) < 100
            assert abs(motion.dy) < 100


def test_easing_hits_endpoints():
    for easing in (
        "linear",
        "ease-in",
        "ease-out",
        "ease-in-out",
        "cubic-bezier(0.2, 0, 0, 1)",
    ):
        assert ease(0.0, easing) == 0.0
        assert abs(ease(1.0, easing) - 1.0) < 1e-9
        previous = -1.0
        for step in range(11):
            value = ease(step / 10, easing)
            assert value >= previous - 1e-9
            previous = value
