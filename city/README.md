# Kastoria — isometric pixel city

Two parts of Kastoria rebuilt from OpenStreetMap as a night-time pixel-art diorama:

| Area | Grid squares (see `../reference/osm/kastoria_city_map.svg`) | What is there |
|---|---|---|
| Κέντρο | E6–F7 (1 × 1 km) | the old town, Μεγ. Αλεξάνδρου, the lakeside park, Απόζαρι, the lake on both sides |
| Πανεπιστήμιο | B10–C10 (1 × 0.5 km) | Πανεπιστήμιο Δυτικής Μακεδονίας, Παράρτημα Καστοριάς, its restaurant, Γήπεδο Νταηλάκη |

This is the viewer. The walking game (memories, the bus to the graduation) goes on top of it later.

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

Addresses: `?area=university`, `?mood=day`, `?pixel=0`.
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
| `src/ground.js` | the slab, water with shimmer, parks, pitches, parking, residential land |
| `src/props.js` | instanced trees, streetlamps (glow and light pool), rooftop units, parked cars, pedestrians |
| `src/camera.js` | isometric orthographic camera, pan, zoom steps, 90° turns, snapping to the pixel grid |
| `src/pixelPass.js` | low-res render target, 1 px outlines from depth, Bayer dithering, palette snap, hard upscale |
| `src/config.js` | every tunable number and colour, both palettes |
| `src/random.js` | seeded randomness: the city is the same on every load |

The whole city is about 35 draw calls: all walls are one mesh, every repeated object is one InstancedMesh.

## Data

`public/data/*.json` are cut from the OpenStreetMap download of 2026-11-25.
Map data © OpenStreetMap contributors, ODbL. The credit is on the page and must stay.
