"""SceneView -> draw-op geometry for the seven templates.

The layout constants mirror ``src/render/templates/layout.ts`` in spirit
(relative sizing, stable entity ids) but are expressed in pixels for the
requested canvas. No algorithm state is computed here: only presentation
fields from the SceneView are read.
"""

from .geometry import (  # noqa: F401
    Element,
    PALETTES,
    Palette,
    clone_element,
    palette_for,
    scene_geometry,
)
