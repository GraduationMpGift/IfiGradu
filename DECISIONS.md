# Decisions

What we decided for the Kastoria project, and why, newest state first. The working code lives in
`city/` (see `city/README.md`). `BUILD_GUIDE.md` and the root `README.md` describe the earlier
walking game and are out of date where they disagree with this file.

## Where we are now (2026-11-26)

An isometric, night-time, pixel-art diorama of Kastoria built from OpenStreetMap, in `city/`.
You open it on the whole town and zoom in to discover it. The next step is the memories: places to
find, each shown as a polaroid with a short description underneath.

## The game

| Date | Decision | Why |
|---|---|---|
| 2026-11-26 | **New scope:** no walking character. The player zooms into the city and discovers places we have been; each place opens as a **polaroid with a short description** below it. | Watching the city is relaxing; discovering places by zooming fits that better than walking. |
| 2026-11-26 | The view opens zoomed out on the whole map, at the closest zoom that still shows all of it. | Discovery starts from the overview. |
| 2026-11-25 | Build the city as a **viewer first**, put the game on top after. | Get the look right before the gameplay. |
| 2026-11-25 | The earlier third-person walking game (memories, joke boxes, portals, bus to the graduation) is no longer the plan. Its code is still in the repo root (`src/`, `index.html`) but is not being developed. | Replaced by the new scope above. |

## The map

| Date | Decision | Why |
|---|---|---|
| 2026-11-25 | **Rebuild from OpenStreetMap**, not from hand-traced maps. The hand-traced zones, the Street View frames, the source videos and `Untitled.png` were deleted (they are still in the first git commit). | The traced maps were up to 10–25 m off and the result did not look right. |
| 2026-11-25 | Download the **whole city once** (`reference/osm/kastoria_city.json`, box lat 40.500–40.548, lon 21.235–21.305, every node, way and relation). Pick sections from the grid map `reference/osm/kastoria_city_map.svg` (500 m squares, columns A–L, rows 1–11, no names on it). | Choose areas later without new downloads. |
| 2026-11-25 | First areas: E6–F7 (centre) and B10–C10 (university, as a separate area). | First test of the look. |
| 2026-11-26 | **One map: grid squares B5–K10** (4.5 × 3 km): the town, the old town, the whole peninsula with its wooded hill and the monastery, Καλλιθέα, ΛΥΒ, Νταηλάκη, the lakeside road, and the university (C10). | A bigger town to discover. Taken from the user's screenshot; changing it is one line in `city/src/areas.js`. |
| 2026-11-25 | **Bake the data into the page** (`city/public/data/kastoria.json`, `npm run bake`), not fetch it from Overpass when the page opens. The live Overpass fetch and dropping a `.osm`/`.geojson` file stay as dev tools. | Overpass returned 502 errors on most tries; the published page must work on its own. |
| 2026-11-26 | Besides the original tag list, keep `natural=wood|scrub|heath|grassland` and `landuse=meadow`. | The peninsula hill and the western hills are tagged that way; without them they came out bare. |
| 2026-11-25 | Credit **"© OpenStreetMap contributors"** stays visible on the page. | Required by the ODbL licence. |

## The look

| Date | Decision | Why |
|---|---|---|
| 2026-11-25 | **Isometric pixel art at night**, after the reference picture: orthographic camera at the true 2:1 angle, drawn at about 300 px tall and scaled up with hard pixels, 1 px dark outlines, Bayer dithering, a 32-colour night palette. Day mode is a toggle. | The user's spec and reference image. |
| 2026-11-25 | Pan by dragging, zoom in fixed steps, turn in 90° steps (Q/E or buttons); the camera snaps to the pixel grid. | Crisp pixels, no shimmer. |
| 2026-11-25 | Night lighting raised and an exposure lift added before the palette snap. | Too dark, and everything fell into the two or three darkest colours. |
| 2026-11-25 | Outlines come from the second difference of depth, scaled by zoom. | Comparing neighbours directly outlined every ground pixel, because the iso ground slopes away from the camera. |
| 2026-11-25 | Open ground is a medium paved grey, asphalt is darker; water a deeper blue than the page background. | Streets and the lake have to read clearly. |
| 2026-11-26 | Lamps only where a building is within 50 m. | Lamps on every country and forest road swamped the view. |

## The technology

| Date | Decision | Why |
|---|---|---|
| 2026-11-25 | **Vite + Three.js 0.170.0, plain JavaScript, no React.** | React would add download size and does nothing for 3D speed on phones; Vite gives a small minified bundle and instant reloads. |
| 2026-11-25 | Code split as the spec asks (`osm.js`, `project.js`, `buildings.js`, `roads.js`, `props.js`, `pixelPass.js`, `main.js`), plus `config.js` (every number and colour), `random.js`, `camera.js`, `areas.js`, `ground.js`. | One job per file. |
| 2026-11-25 | **All walls are one mesh; windows are worked out in the wall shader** from the floor count and the building's id, not painted into textures. 40–60% lit per building. | Hundreds of buildings for one draw call and no texture memory: the key to running on phones. |
| 2026-11-25 | Everything random is **seeded** (by OpenStreetMap id where there is one). | The city looks the same on every load. |
| 2026-11-26 | Repeated things (trees, lamps, cars, rooftop units) are **InstancedMesh in 500 m tiles**; paint, curbs, cars, people and rooftop units are **hidden when zoomed far out**; woods are planted sparser than parks. | The whole-map view is about 190 draw calls and 625k triangles. |
| 2026-11-26 | Lake and land areas are **filled with the stencil buffer**, one bit per kind of area, instead of being triangulated. | The lake and the big wood have long, twisted outlines that broke the triangulation (wedges across the land). |

## Bug fixes (2026-11-30)

| Problem | Decision | Why |
|---|---|---|
| The map ended in a hard-edged slab in a dark void, with empty corners. | **The world carries on past the edge and fades into the night.** Land cover (woods, fields, grass, water) is drawn 2.5 km past the map, from an extra land-cover download (`reference/osm/surroundings.json`). The pixel pass fades every pixel past the map's edge into the background, starting 120 m inside. Panning stays inside the map. | Presentable from every view; the cut edges of woods and roads blend away. |
| The water was flat. | **Shore-aware water:** a soft map of the lake (its outline blurred) tells the shader how far each point is from the shore. Lighter shallows, a thin foam line that swells and fades, glints drifting on open water, and warm lamp reflections near lit shores at night. | Prettier, and cheap: two small one-byte textures. |
| A tall building stood by the lakeside car park on Λεωφ. Κύκνων. | It was the public toilets (58 m², no height, so it got a random 6–15 m). Removed through **`city/src/fixes.js`**, a list of corrections by OpenStreetMap id. Also: any building under 70 m² with no height is now one storey. | It is not there to see in real life; kiosks and sheds should not become towers. |
| The car park was drawn as dark grid lines. | The parking aisles are now lanes in the car-park colour (the bake had dropped the `service=parking_aisle` tag). Cars are parked nose-in on both sides of every aisle, rows of trees stand between back-to-back bays, and a lit sidewalk runs round the edge. | Matches the real lakeside car park. |
| The open-air theatre in the Ολυμπιακής Φλόγας park was a block. | Anything tagged `theatre:type=amphi` is drawn as **tiers of seats round a stage**, open on one side, sized from its outline. No trees inside it. | It is a mini theatre, not a building. |
| Whole neighbourhoods had almost no buildings (ΛΥΒ, Νταηλάκη). | **Microsoft Global ML Building Footprints** (ODbL, `reference/msbuildings/`) fill the gaps: an outline is added only where OpenStreetMap has none, with 1–4 floors from its size. 1,984 buildings added (about 3,000 in all). The page credits Microsoft. | OpenStreetMap has only 15 buildings in Νταηλάκη against 490 in the old town; nobody has mapped them. |

## Still open

- The memories: which places, with a photo and a short text for each. A name or an address is enough to find them on the map.
- How a place is found: markers that appear as you zoom in, and how the polaroid opens.
- Not yet tested on a real phone; turning the view (Q/E) was never seen in a screenshot.
- The university area: check whether the Microsoft outlines filled it enough.
- Microsoft outlines have no real heights (floors are guessed from size), and the amphitheatre's open side faces south by assumption (`CONFIG.theatre.openTo`).
- Day mode works but is less polished than night.
- `BUILD_GUIDE.md` and the root `README.md` still describe the old walking game.
- Nothing is committed yet.
