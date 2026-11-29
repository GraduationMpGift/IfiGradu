# Microsoft Global ML Building Footprints: Kastoria

`kastoria_ms.geojson` holds the building outlines from Microsoft's Global ML Building Footprints
(machine-traced from aerial imagery) inside the city box lat 40.500–40.548, lon 21.235–21.305:
4,192 outlines, no heights.

- Source: quadkey 122011110 (Greece), release 2026-02-03, downloaded 2026-11-30 via
  `dataset-links.csv` from minedbuildings.z5.web.core.windows.net
- Licence: ODbL. The page credits Microsoft next to OpenStreetMap.

The bake (`city/tools/bake.mjs`) adds an outline only where OpenStreetMap has no building, and gives
it a floor count from its size. It fills neighbourhoods OpenStreetMap barely maps (ΛΥΒ, Νταηλάκη).
