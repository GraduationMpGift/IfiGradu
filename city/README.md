# Kastoria — isometric pixel city

Kastoria rebuilt from OpenStreetMap as a night-time pixel-art diorama: grid squares **B5–K10** of
`../reference/osm/kastoria_city_map.svg`, 4.5 × 3 km. The town and the old town, the whole peninsula
with its wooded hill and the monastery, Καλλιθέα, ΛΥΒ, Νταηλάκη, the lakeside road and the university.
About 3,000 buildings, 850 streets, 15,000 trees and bushes. Past the map's edge the lake, woods and
fields carry on and fade into the night.

The page opens on the whole town; you zoom in to discover it. The memories (places to find, shown
as polaroids with a short text) come next.

## Run

Needs Node 18 or newer.

```
npm install
npm run dev        open the address it prints; on a phone on the same Wi-Fi, use the Network address
npm run build      makes dist/, the folder to publish (GitHub Pages, Netlify, any static host)
npm run bake       cuts the areas out of ../reference/osm/kastoria_city.json into public/data/
```

## Controls

| | Mouse / keyboard | Touch |
|---|---|---|
| Move | drag | drag with one finger |
| Zoom (fixed steps) | wheel, `+` `-` | pinch, the − + buttons |
| Turn 90° | `Q` `E` | ⟲ ⟳ |
| Night / day | `N` | ☾ / ☀ |
| Dithering on / off | `D` | ▦ |
| Pixel pass on / off | `P` | |

Addresses: `?mood=day`, `?pixel=0`, and `?x=-500&z=-580&zoom=9` to look at a point (metres east and south of the
map's middle) at a zoom step (0 is the farthest). The old town is around `x=-500&z=-580`.
In `npm run dev` only: the **⟳ OSM** button fetches the area live from Overpass (cached, so reloads do not
query again), and an `.osm`, Overpass `.json` or `.geojson` file dropped on the page is shown instead.

## How it is built

| File | Job |
|---|---|
| `src/areas.js` | the areas as latitude/longitude boxes, and the tag filter shared by bake, live fetch and dropped files |
| `src/osm.js` | loading (baked file, live Overpass, dropped file) and sorting elements into buildings, roads, water, green, parking, trees |
| `src/project.js` | latitude/longitude to metres (equirectangular round the box centre), cutting to the box, finding junctions |
| `src/buildings.js` | footprints raised to `height`, else `building:levels` × 3.2 m, else 6–15 m from the id; parapets, flat roofs; windows worked out in the wall shader |
| `src/roads.js` | road ribbons by type, tiled sidewalks, curbs, centre lines, double yellow lines, zebra crosswalks; spots for lamps, roadside trees, parked cars, walking lines |
| `src/ground.js` | the slab, water with shimmer, woods, scrub, parks, pitches, parking, residential land; areas are filled with the stencil buffer, so the long lake and wood outlines need no triangulating |
| `src/props.js` | instanced trees, streetlamps (glow and light pool), rooftop units, parked cars, pedestrians |
| `src/camera.js` | isometric orthographic camera, pan, zoom steps, 90° turns, snapping to the pixel grid |
| `src/pixelPass.js` | low-res render target, 1 px outlines from depth, Bayer dithering, palette snap, hard upscale |
| `src/config.js` | every tunable number and colour, both palettes |
| `src/fixes.js` | corrections where the data does not match the town (things to remove, floor counts), by OpenStreetMap id |
| `src/random.js` | seeded randomness: the city is the same on every load |

The whole map is about 190 draw calls and 625k triangles seen from the farthest zoom: all walls are one
mesh, repeated objects are InstancedMesh in 500 m tiles (tiles off screen are skipped when zoomed in), and
paint, curbs, cars, people and rooftop units are not drawn when zoomed far out.

## Data

`public/data/kastoria.json` is made by `npm run bake` from three downloads:

- `../reference/osm/kastoria_city.json`: the whole city from OpenStreetMap (2026-11-25)
- `../reference/osm/surroundings.json`: land cover (woods, fields, water) in a wider ring, for the faded edge (2026-11-30)
- `../reference/msbuildings/kastoria_ms.geojson`: Microsoft's machine-traced building outlines, used only
  where OpenStreetMap has no building (neighbourhoods such as ΛΥΒ and Νταηλάκη are barely mapped)

Map data © OpenStreetMap contributors, ODbL. Building outlines © Microsoft, ODbL. Both credits are on the page and must stay.
