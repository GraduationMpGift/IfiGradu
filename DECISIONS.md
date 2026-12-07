# Decisions

What we decided for the Kastoria project, and why, newest state first. The working code lives in
`city/` (see `city/README.md`). The earlier walking game was removed on 2026-12-03.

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

## Contributors and coordinates (2026-11-30)

| Request | Decision | Why |
|---|---|---|
| No OSM button and no credit line across the top. | The dev-only "⟳ OSM" button (live Overpass download) is gone. In its place a **"© Contributors" button** opens a window with every credit (OpenStreetMap, Microsoft, Sentinel-2/EOX, Copernicus DEM, three.js) and what is on the map (buildings, streets, trees, lamps, …). The line across the top is gone. Escape or a click outside closes it. | A cleaner screen; the licences still ask for the credits to be easy to find, and the button is always on screen. |
| Know exactly where a screenshot is. | **Coordinates next to the mouse:** x and z in metres from the middle of the map (the numbers the page takes as `?x=..&z=..`), the grid square (e.g. F6) and latitude/longitude, measured on the hilly ground. **C** copies a link that opens the page at that spot, at the same zoom and mood. Not shown on touch screens. | The user sends screenshots of places to fix; with the coordinates in them the spot can be opened directly. |

## Places by hand: the café (2026-11-30)

| Request | Decision | Why |
|---|---|---|
| A café at the foot of the big block by the north lakeside park (x -505, z -752, E6), built like the photo of Σουλάτσο, not a tent. | **`src/places.js`: places put on the map by hand**, each at a point from the mouse coordinates (not from the data). The café is **a real shop built onto the block's wall**: a plaster block with a flat grey roof, a parapet and rooftop units; a **shopfront picture drawn pixel by pixel** (dark-framed glass bays with mullions and a transom, red chairs and a dark room by day; a warm room with a brick wall, pendant lamps and chairs by night, when it glows), a stone pillar and a door; a **red awning** with folding arms over one side and a **green glass canopy on dark steel rafters and brackets** over the door side; the **round drum sign** (green, red ring, white name band); black wall lanterns. In front, a paved terrace on a low stone platform: round wooden tables with red, white and grey chairs, small tables along the glass, **high tables with stools** under the canopy, the **long wooden bench on red legs**, two big trees, **strings of little green lights** on poles, people at about half the seats, and a **waiter** going from the door to the tables and back inside. Settings in `CONFIG.cafe`. | The user wanted the café itself, matching the photo. |
| Too small to see. | Tables, chairs and people are a little larger than life and kept out of the outline pass so they keep their colours. Two closer zoom steps (6 and 8 picture pixels a metre) were tried and **taken out again at the user's request**: up close the walkers showed as boxes. The closest zoom is 4 again. | At the closest zoom a café table is 3 pixels. |
| The night palette had no bright green for the lights. | Two greens added to both palettes (34 colours). | They snapped to white. |
| The café looked like a glass box on a stone platform stuck to the block, caged in green lights; the street photo shows it is the block's ground floor, with a strip of the square in front. | **Rebuilt after the street photo.** The shop is now **the ground floor of the block** (shopfront set 0.6 m out from the wall, no roof of its own), with the **block's balconies** (slab, rail, balusters) above. A **bigger red awning** (with a side cheek) and the green canopy. Tables and red chairs stand **at street level under the awning on green artificial grass**; three motorbikes at the end. The green lights are only **a string along the awning and canopy edges** (no poles around the terrace). Out from the café, as in the photo: the café's sidewalk, a **curb, a grass strip with pale-trunked plane trees and benches facing the walk** (no trees right in front of the café, so the terrace shows), a **flagstone walk** (irregular grey stones) along the park with **lamps** (drawn and lit with the town's lamps) and **people strolling**, and on the park side **purple-leaved trees** and a **little playhouse** with a striped post. The strips run along the block until they reach a building or a street (at most 45 m each way past the café). Everything follows the ground. A red and a plum added to the palettes (35 colours each; at most 36). | The real place: the café is part of the building, and the square in front of it is a walk between lawns and trees. |

## Roads: patches and crosswalks (2026-11-30)

| Request | Decision | Why |
|---|---|---|
| Patches of sidewalk showing through the asphalt (and asphalt through paving) at junctions on the slopes, e.g. x -511, z -688. | **The road layers are drawn in a fixed order and do not write depth** (`roads.js`): sidewalks, car-park edges, footpaths, asphalt, aisles, curbs, paint, each over the ones before. They still hide behind buildings, cars and trees. | Each strip follows the ground only at its own points; on the hills two layers 1–2 cm apart crossed each other, so the lower one showed through in patches. |
| Far too many crosswalks (every arm of every junction). | **Crosswalks only at crossroads of a busier road** (tertiary or more) **among buildings** (one within 30 m), **one per crossroads**, across its busiest arm, **none within 80 m of another**, and none that would lie on another road. About 80 in the whole town. Settings in `CONFIG.roads`. | Kastoria has zebras at the main crossings, not at every corner. OpenStreetMap's own crossing points were not downloaded (the map data has only ways), so this is a rule, not the real places. |
| A street lamp stood in the middle of a junction. | Street lamps stay 3 m off the asphalt of every other street (`lampClear`). | They were only kept off the other street's asphalt by 0.5 m, so at wide crossroads they landed in the crossing. |

## Gardens between the houses (2026-11-30)

| Request | Decision | Why |
|---|---|---|
| Large parts of town were one flat grey (at night flat blue) ground round the houses, and the grass stopped on a line (e.g. x -1613, z 757, C9). | The town ground (within about 25 m of buildings) is now **a patchwork of plots** (`src/gardens.js`, drawn in the land shader): **lawns, orchards, vegetable gardens in rows, bare earth and tiled yards**, more yards right by the houses. Between neighbours **a hedge, a low wall, or nothing**. **Fruit trees in rows in the orchards**, and now and then one on a lawn, a yard or bare earth (about 2,600; only drawn up close, like the woods; never on a plot's border, by a wall, in a park or a car park). Far out, where a plot would be only a few pixels, plain paving as before. Settings in `CONFIG.gardens`; colours `garden`, `orchard`, `veg`, `soil`, `yard`, `hedge`, `gardenWall` in both moods. | The neighbourhoods of Kastoria are houses among gardens and yards, not concrete. It was not the heights: the shader painted everything near buildings one paving colour. |
| Stray specks and squares of garden out in the fields, and a messy mix at the town's edge (x -1938, z 1003; x -2119, z 1132). | **A whole plot is garden or field**, as the town mask says at its middle, so the town ends along plot borders (no ragged 6 m blocks any more). Hedge and wall lines are about one pixel wide (measured across the squashed view, not along it). Less bare earth (8 % of the other plots), so the gardens stand apart from the tan fields. | Deciding pixel by pixel with noise left islands and squares wherever the mask was near its threshold; the lines were twice as thick one way, which made long beige streaks. |
| Trees standing on the lake by the lakeside houses (x -555, z -276). | **No tree on the water:** every tree (gardens, parks, car parks, along roads, single mapped trees, the lakeside) must stand on dry ground with 2 m to spare (`shoreMargin`), tested on the shore's 1 m water map (`shore.js`, `isWet`). | The gardens round houses on the shore reached out over the water, and nothing checked for it. |
| The garden patchwork looked mixed; wanted as one thing (x -1885, z 1347). | **The gardens are one lawn**, with trees scattered on it (a chance of one every 5 m), no hedges, walls, yards, orchards, vegetable rows or bare earth. Far out the town ground is the same lawn colour (no more grey paving). The plot code stays: raising `borders`, `yard` and `kinds` in `CONFIG.gardens` brings the patchwork back. | The user's choice. |
| A big flat brown area (x -1966, z 1390), thought to be the heights. | Not the heights: it is **scrub** in the land cover from the satellite picture, drawn as one flat colour. The land cover now has **soft patches of a second shade** (about 22 m across, smooth noise): greener grass over the scrub, lighter strips in the fields, lighter lawn in the meadows; and **small bushes dotted over the scrub** (up close). Woods stay as they were. Settings in `CONFIG.terrain.land`, colour `farmAlt` in both moods. | Flat colours over hundreds of metres looked unfinished; patches and bushes make it read as dry meadow and fields. |

## Ερμού and the night club (2026-11-30)

| Request | Decision | Why |
|---|---|---|
| Ερμού (the pedestrian street from 11ης Νοεμβρίου up through the old town) with shops and people walking, like its photo. | **`src/street.js`**, placed in `PLACES` by its OpenStreetMap way (160059519). **Two red brick lines** in the stone paving; **shopfronts on the ground floor of every wall along the street** (units of about 4.5 m: framed window with goods, glass door, coloured sign band; 45 % with a small awning in red, grey, cream or teal; 35 % with a sign hanging out); **22 people strolling** up and down, now and then stopping at a window. At night the windows glow, their light lies on the paving, and **strings of warm lights zig-zag across** the street. Settings in `CONFIG.street`. | As in the photo. The street is 5 m wide between blocks of 4 to 6 floors, so from above it shows best turned (`Q`/`E`). |
| A little night club at x -625, z -691, with RGB lights going up and down and people queuing to get in. | **`src/club.js`**, on the longest wall near the point (a 9 m one-storey building on Ερμού, by 11ης Νοεμβρίου). **Black frontage** with door and posters, a **sign with the name** ("CLUB", in the config) and **neon strips chasing through the colours**; **four light beams on the roof tilting up and down and sweeping**, each changing colour and fading out along its length; a **coloured pool of light** in front; a **queue of 10 behind a velvet rope on brass posts**, a **bouncer**; every 3 to 8 s the first goes in and someone new walks up to the end. **Closed by day** (no queue, no beams, neon off). No shopfronts or light strings of the street on or near it. Four neon colours added to the night palette (39 colours; at most 40). Settings in `CONFIG.club`. | The user's idea. |
| Links to a point opened off centre in the hilly old town. | `?x=..&z=..` now centres on the ground's height there, not on the lake level; `&turn=` added for quarter turns. | The old town is tens of metres above the lake. |

## Memory spots (2026-12-01)

| Request | Decision | Why |
|---|---|---|
| A cute yellow "!" floating slowly up and down on 13 spots; a click shows a cute text and 3 polaroids spread out, with arrows to go through them up close. A folder per spot where the pictures can be swapped for photos or videos (silent, looping). | **`public/memories/`**: `spots.json` (folder, x, z, a note) and one folder per spot (`01` … `13`) with `memory.json` (title, text, captions) and `1`, `2`, `3` in **any picture or video format, found by name** (a video wins over a picture with the same number; capitals work), so swapping a .jpg for an .mp4 needs no edit. Stand-in pictures from `tools/memory-placeholders.ps1`; instructions in `public/memories/HOW-TO.md`. **`src/memories.js`**: a pixel-art "!" (yellow, darker shade, white shine, dark outline) **bobbing** with a breathing shadow, drawn over the picture so it stays crisp and readable at every zoom (a little bigger up close); opened spots look softer (remembered in the browser). **`src/viewer.js`**: a cream card with a red handwritten title, the text and **three polaroids** dropping in at slight angles; a click on one or the **arrows** lift it **up close** (whole picture, caption, "2 / 3"), arrows go round, `Esc`/✕ back. Videos play muted, looped, inline. Texts are Greek stand-ins. Settings in `CONFIG.memories`. | The user's design. The old build guide's `places/` layout was not followed (it belongs to an earlier version of the game); only its idea of a small JSON per folder was kept, since a website cannot list a folder by itself. |

## The bakery (2026-12-01)

| Request | Decision | Why |
|---|---|---|
| The bakery of the photo (Υφαντίδης), with lights and people sitting, at memory spot 06 (x -1079, z -454). | **`src/bakery.js`**, in `PLACES`: on the corner block of Αθανασίου Διάκου and Γραβιάς. The terrace wall is the longest wall by the point (8 m, on Διάκου); the shop windows **wrap round the corner** onto Γραβιάς (9 m). **Olive-green framed windows** with counters, pastries and shelves (glowing at night), **white balconies** with railings above, a **grey awning** and a **scooter** on the side street. The **terrace**: a wooden deck, **dark lattice fences** with a way in, **yellow flower boxes** on the rail, **dark steel posts, beams and rafters** under a mostly clear glass roof, **six hanging lamps** (warm glow and light on the deck at night), **tables with yellow and olive chairs**, **people at about 60 % of the seats**, the **square dark sign with the white dove** on a post at the corner (lit at night), a **little Greek flag** on the fence. Thin parts are kept out of the outline pass. Settings in `CONFIG.bakery`. | As in the photo. |
| The "!" sat on top of the place it marks. | The memory marks **float 8 m over their spot** (`CONFIG.memories.lift`); the shadow stays on the ground. | So the place under it can be seen. |

## The theatre and the park lights (2026-12-01)

| Request | Decision | Why |
|---|---|---|
| The open-air theatre in the Ολυμπιακής Φλόγας park (x -812, z -489): only the middle should be a full circle, as in its aerial photo. | **The stage in the middle is a full round disc** (pale paving with radial joints) with a **low rim**, on a level base at the height of the highest ground under it, so it no longer sinks half into the slope. Round it, **three rows of seats as arcs open on one side** (towards west-south-west, `openTo` 155, 100° wide, assuming the photo is north-up), each a step up and never below the ground along it, and **one thin outer arc** with grass between. On the downhill side the seats show their stone face. Settings in `CONFIG.theatre`. | A first try made every row a full ring; the user meant only the stage. |
| Lights round the park. | **Lamps along every path through a park or garden**, every 18 m on alternate sides (`parkLampEvery`), not on the water or by a car road, and a **ring of 6 lamps round each open-air theatre** (`theatreLamps`). Drawn and lit like the town's lamps (glow and light pool at night). | The parks were dark at night between the lit streets. |

## Traffic (2026-12-01)

| Request | Decision | Why |
|---|---|---|
| Light traffic: cars passing by with their lights on, the light travelling with them. | **`src/traffic.js`**: **70 cars** on the car streets (none on service roads or car-park aisles), more on busier streets (`weight` by street type), **13 to 22 km/h** (first 140 cars at twice the speed; halved at the user's request), in the **right-hand lane**; at the end of a street they go on into a street meeting there (the straighter, the likelier), and turn round at dead ends. At night: **two headlights, two red tail lights**, and a **pool of light on the road ahead** that moves with the car. Far out the cars are not drawn but their lights still move through the town. Settings in `CONFIG.traffic`. | The user's idea. Checked by running a minute of traffic on the real map outside the browser: every car moving, no car lost. |

## The fountain (2026-12-01)

| Request | Decision | Why |
|---|---|---|
| The fountain of the photo, in the park at x -729, z -501. | **`src/fountain.js`**, in `PLACES`: a **paved circle** (light stones, joints, a **red band**), level on the highest ground under it with a stone base on the low side; a **basin** of stone blocks (10 m across), 0.7 m high, with a **blue rim**; **light turquoise water** with ripples drifting; a **tall jet** in the middle with **spray** thrown up and falling back, and **six small jets** round it (jets and spray kept out of the outline pass, so they stay white); at night the **water glows** and lights the paving. A **short paved path** joins the circle to the nearest footpath (18 m away), and the park's trees keep off both. Settings in `CONFIG.fountain`. | As in the photo. |


## The map's edge: a sea of clouds (2026-12-07)

| Request | Decision | Why |
|---|---|---|
| The fog and the cut-off at the map's edge looked bad by night and day: a grey dotted veil over everything, then a hard diamond where the land ended. Wanted fixed in a creative way, good on PC and phones. | **The town floats in a sea of drifting pixel clouds** (`src/pixelPass.js`). Past the edge the land is covered by clouds that **roll in over it, the cloudy parts first**, in ragged banks that drift with the wind, and cover everything well before the surroundings end (1000 m out of 1500), so the end of the land is never seen. **Two cloud layers** drift at different speeds and slide past each other when the map is dragged (the low one slower, as if far below); the high clouds have **rims lit from the sun or moon**, shaded far sides, and **cast shadows** on the low layer. **At night** the clouds are moonlit grey (not blue, so they never look like the lake) and **stars twinkle** in the gaps; **by day** white clouds over a warm haze, and a few **birds** glide by, flapping. All flat colours with a few pixels of dithered edge at every zoom; no more dotted veil. Settings in `CONFIG.pixel.edgeFade` and `CONFIG.pixel.clouds`, colours in each mood's `fog`. | The old fade turned a share of pixels to the background in a Bayer pattern over 1.4 km and never finished (88 %), so the whole edge was a dotted veil and the end of the drawn land showed. Cheap enough for phones: a few noise lookups per picture pixel, about 150,000 pixels. |

## Still open

- The memories: which places, with a photo and a short text for each. A name or an address is enough to find them on the map.
- How a place is found: markers that appear as you zoom in, and how the polaroid opens.
- Not yet tested on a real phone; turning the view (Q/E) was never seen in a screenshot.
- The university area: check whether the Microsoft outlines filled it enough.
- The land cover is sorted from satellite colours by simple thresholds (`CONFIG.terrain.landcover`); some fields may be called scrub or the other way round.
- Quay or reeds is decided by how close a road is; check the real shore in places (and whether the four mapped reed beds should be used).
- The credit line at the top is long; check it on a phone.
