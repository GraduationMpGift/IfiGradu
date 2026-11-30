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

## Alignment (2026-11-30)

| Question / problem | Decision | Why |
|---|---|---|
| Rebuild the whole map from Microsoft's data? | **No.** Microsoft has only building outlines (no streets, lake, parks, names or heights). OpenStreetMap stays the base; Microsoft only fills buildings OpenStreetMap lacks. | Measured on 1,051 buildings in both sources: no shift between them (median 0.2 m), so Microsoft would not align anything better. |
| Streets ran through buildings (4.3 km of street centre lines inside buildings). | The bake **leaves out any Microsoft outline that a street runs through** (479 of them; 1,505 kept). | In narrow streets the machine tracing merges a row of houses and the lane between them into one blob. Down to 40 m, mostly mapped archways. |
| Roads and sidewalks ran under walls (about 20% of residential, tertiary and primary street edges). | **Streets are fitted to the room between their buildings** (`fitStreets` in `project.js`): each street is cut into 40 m sections; each section's room is twice the distance to the nearer wall, at its second-narrowest point; sidewalks shrink, then go, then the road narrows to a minimum for its kind (old-town lanes down to 2.8 m). | The spec's fixed widths (residential 7 m + 2 × 2.4 m sidewalk) are far wider than Kastoria's streets, and OpenStreetMap's street lines are often not centred between the houses. Down to about 5%, mostly at corners. |

## Day colours (2026-11-30)

| Problem | Decision | Why |
|---|---|---|
| Day mode was grey-blue and colourless. | **Every surface has a day and a night colour** (`CONFIG.surfaces`, switched by `src/tints.js`), and a **new day palette taken from the aerial view of Kastoria**: terracotta roofs (some grey concrete), sand and plaster, olive-brown dry hills, greens, the teal lake, light grey streets. The map fades into a warm haze by day. | Only the lights used to change, so surfaces kept their night colours and snapped to a grey-blue palette. |
| Fading teal water into the haze made coloured stripes. | The edge fade is now a **dither between two colours**: each pixel is either its own colour or the background, with more background further out (Bayer pattern). | Mixing first made every palette colour in between appear as a ring. |
| Zoomed far out, outlines turned the town into a dark mass. | Outlines get lighter the further out you zoom. | |

## Satellite colours and real terrain (2026-11-30)

| Problem / question | Decision | Why |
|---|---|---|
| Greens, coastline and mountains did not look like Kastoria. | *(Replaced the same day, see the next section: the picture is now only used to work out the land cover.)* **Satellite colours from Sentinel-2 cloudless 2024 (EOX)**, not Google: the ground shows the real greens, dry hills and fields. Near buildings the ground turns to plain paving (the satellite shows blurred roofs there). The flat colours for woods, scrub, grass and fields are gone; parks, pitches and car parks keep theirs. | Google's terms forbid copying its imagery; Sentinel-2 cloudless is free (CC BY-NC-SA 4.0, non-commercial, fine for a gift). |
| The map was flat. | **Real heights from the Copernicus DEM GLO-30**, smoothed (it includes roofs and trees), on a 25 m grid; the lake's level is 0. Every road vertex, building, tree, lamp, car and pedestrian sits on the ground; buildings stand on the lowest ground under them. | Kastoria is hilly: the old town rises from the shore, the peninsula hill and the mountains round the lake. |
| Roads sank into hills; the shore had teeth. | Heights are worked out on the same triangles the ground is drawn with, roads float 35 cm above it, and the land is not drawn inside the mapped lake outline (stencil). | Interpolation and drawn triangles disagreed on slopes; ground triangles crossed the water level at angles. |
| Trees on the hills became dark specks far out; the frame grew to 1.3M triangles. | Woodland trees and bushes are drawn only from zoom 0.75 up; road joints only at real bends; park, pitch and car-park fills only over their own area. | Whole view back to about 640k triangles. |

## Painted land and a real shore (2026-11-30)

The user liked the heights but not the satellite photo pasted over the ground, and found the
shore ruined. Reference: aerial and street photos of Μεγ. Αλεξάνδρου and Λεωφ. Κύκνων.

| Problem | Decision | Why |
|---|---|---|
| By day and night the ground looked like a pasted satellite photo. | **The satellite picture is no longer shown.** `npm run terrain` sorts its colours into four kinds of land cover (fields and bare ground, grass, woods, dry scrub) on an 8 m grid, tidies away specks, and writes `public/data/landcover.png` (no more `satellite.jpg`). The ground shader shows each kind in a flat colour from the mood's palette, with smooth curved edges between kinds. The hills keep their shape from the light. OpenStreetMap's woods win over the satellite's colours. | It keeps the real places of the greens, woods and dry hills, but in the same flat pixel-art colours as everything else, and night is simply the night colours. The peninsula's woods look grey from space; OpenStreetMap has them as woods. |
| Every lone house in the fields stood in a round tan patch. | Paving only where buildings stand close together (buildings grown 25 m, then widely blurred). | Paving is for town; a house in the fields stays in the fields. |
| A dark ditch ran along the whole shore, and a band of "woods" round the lake. | The lake's grid points sit at the bank height (0.6 m) instead of 3 m under water, so no ground triangle dips below the water outside the shore. Land cover next to the lake is taken from further inland. | The ditch was the ground sloping down to the lowered lake bed; the band was the shore mixing with dark water in the satellite. |
| The shore was bare tan ground. | **A real lakeside** (`src/shore.js`): a **lawn** 55 m deep along the lake (not right by buildings), **trees** in a row along the water and some further back, a **low bank**, a **stone quay** with paving along the top wherever a car road runs within 14 m of the water (about 9 km), and **reed beds** standing in the water along the rest, in patches (wide and narrow, with a ragged top), with **muddy, weedy water** round them. A lake has no surf: the foam line is now faint, and gone by the reeds. | Like Μεγ. Αλεξάνδρου (quay, promenade, trees) and Λεωφ. Κύκνων (lawn, trees, reeds, muddy shallows) in the photos. OpenStreetMap maps only four reed beds, so they are placed by rule. |

## Lakeside promenade (2026-11-30)

| Problem | Decision | Why |
|---|---|---|
| The lakeside needed a pedestrian zone. | **A paved promenade** (`src/shore.js`, `CONFIG.shore.promenade`): 4 m wide, about 10 m in from the water through the lawn, right behind the stone edge at quays, coming closer to the water where the lawn is narrow, and kept clear of roads, buildings and car parks. It runs along the shore wherever a building is within 220 m (about 8 km). Lamps every 20 m on its lake side (their light also falls on the water at night), benches facing the lake, the row of trees beside it, and **300 more people strolling** along it. | The lakeside in Kastoria is a lawn with a walk along it; it should look pretty and lived in. |
| The narrow lakeside on Μεγ. Αλεξάνδρου looked as if it went downhill into the lake. | **The lakeside is level:** the ground is held at bank height up to 35 m from the water, then rises smoothly to the real ground by 120 m (`CONFIG.terrain.flatShore`, made by `npm run terrain`). | The smoothed elevation model ran the old town's hill right down to the water; the real promenade and road are flat. |
| People stood with their feet under the sidewalks since the terrain change. | People walk 0.25 m higher, on top of the paving. | Paving floats 0.35 m above the ground. |

## Piers (2026-11-30)

| Problem | Decision | Why |
|---|---|---|
| The boat pier of the north beach (Προβλήτα Βόρειας Παραλίας, the "καραβάκι") was a thin spit of land with lawn, reeds, two promenades and trees standing in the water. | **Piers are kept from OpenStreetMap** (`man_made=pier`, 6 of them) and drawn as **concrete platforms** just above the water (floating ones low, in wood). Where the lake outline was traced round a pier, it is pulled straight across the pier's base (`project.js`), so the pier stands over the water. The **tour boat** is moored along the big pier, small boats by the floating ones. No lawn, reeds, trees or promenade on or beside a pier. | It is a concrete landing stage for the boat, as in the aerial photo. |
| Other changes made with the pier (keeping everything out of the water, no promenade or reeds on narrow land, lawn and promenade only along the town, no trees on car parks) | **Reverted at the user's request**; only the pier was kept. | |

## Still open

- The memories: which places, with a photo and a short text for each. A name or an address is enough to find them on the map.
- How a place is found: markers that appear as you zoom in, and how the polaroid opens.
- Not yet tested on a real phone; turning the view (Q/E) was never seen in a screenshot.
- The university area: check whether the Microsoft outlines filled it enough.
- Microsoft outlines have no real heights (floors are guessed from size), and the amphitheatre's open side faces south by assumption (`CONFIG.theatre.openTo`).
- The land cover is sorted from satellite colours by simple thresholds (`CONFIG.terrain.landcover`); some fields may be called scrub or the other way round.
- Quay or reeds is decided by how close a road is; check the real shore in places (and whether the four mapped reed beds should be used).
- The credit line at the top is long; check it on a phone.
- `BUILD_GUIDE.md` and the root `README.md` still describe the old walking game.
- Nothing is committed yet.
