// Every tunable number and colour in one place.
export const CONFIG = {
  // ---- look ----
  pixel: {
    targetHeight: 300,      // the low-res picture is about this many pixels tall, whatever the screen
    minScale: 2,            // never fewer than 2x2 screen pixels per picture pixel
    outline: 0.85,          // how dark the 1 px outline is (0 none, 1 full outline colour)
    silhouette: 0.6,        // depth jump, in picture pixels' worth of metres, that makes an outline
    crease: 0.3,            // the same for a fold (wall meets roof or ground)
    dither: true,           // ordered (Bayer) dithering before the palette
    ditherAmount: 0.06,
    // past the map's edge the picture fades into the background: it starts fading this many metres
    // inside the edge, is fully faded this far outside, and never quite disappears (strength)
    edgeFade: { inside: 120, outside: 1400, strength: 0.88 }
  },
  camera: {
    pitch: 35.264,          // true 2:1 isometric: atan(1 / sqrt 2)
    yaw: 45,                // first view; Q and E turn it in 90 degree steps
    turnTime: 0.25,         // seconds for a 90 degree turn
    // zoom steps, in picture pixels per metre; fixed steps keep the pixels crisp.
    // The view opens on the closest step that still shows the whole town.
    zooms: [0.1, 0.15, 0.2, 0.25, 0.375, 0.5, 0.75, 1, 1.5, 2, 3, 4],
    distance: 7000,         // metres from the camera to the point it looks at (beyond the map and its surroundings)
    pinchStep: 1.35         // fingers must spread by this much for one zoom step
  },
  // ---- world ----
  storey: 3.2,              // metres per floor
  parking: { aisle: 6, bay: 2.6, carDepth: 5 },   // metres: aisle width, bay width, how deep a parked car's bay is
  theatre: { tiers: 3, tierHeight: 0.45, opening: 110, openTo: 90, stage: 0.5 },   // open-air theatres: opening in degrees, facing (90 = south)
  randomHeight: [6, 15],    // metres, for buildings with no height or floors in OpenStreetMap
  smallBuilding: 70,        // square metres: below this, a building with no height is one storey (kiosks, sheds)
  surroundings: 1500,       // metres of land, woods and lake drawn past the map's edge (seen faded)
  parapet: 0.6,
  window: { bay: 2.6, lit: [0.4, 0.6] },   // window spacing along a wall; share of lit windows, by building
  roads: {
    // carriageway width in metres by highway type; sidewalks are added outside these
    width: {
      motorway: 14, trunk: 12, primary: 12, secondary: 10, tertiary: 8, unclassified: 7, residential: 7,
      living_street: 5, service: 4, road: 6,
      pedestrian: 5, footway: 2, path: 1.6, steps: 2, cycleway: 2, track: 3, bridleway: 2, corridor: 2
    },
    sidewalk: 2.4,          // on each side of car roads (not service roads), where there is room
    // streets are narrowed to the room between their buildings (project.js, fitStreets)
    minWidth: { motorway: 7, trunk: 6, primary: 5, secondary: 4.5, tertiary: 3.8, unclassified: 3.2, residential: 2.8, living_street: 2.5, service: 2.5, road: 2.8 },   // old-town lanes are this narrow
    minSidewalk: 0.9,       // narrower than this and a street has no sidewalk
    fitStep: 4,             // metres between measurements along a street
    fitSection: 40,         // streets are fitted in sections about this long
    follow: 4,              // metres between points of a road strip, so it follows the hills
    fitMargin: 0.4,         // metres kept clear of the walls
    curb: 0.25,
    dash: [2, 3],           // centre line: metres painted, metres gap
    junctionClear: 3,       // no centre line this far past the edge of a crossing road
    crosswalkGap: 2,        // from the edge of the crossing road to the crosswalk
    crosswalkDepth: 3       // how long the stripes are, along the road
  },
  props: {
    lampEvery: 25,
    lampReach: 50,          // streets get lamps only where a building is within this many metres
    roadTreeEvery: 15,      // along primary roads
    parkTreeArea: 70,       // one tree per this many square metres of park
    woodTreeArea: 220,      // ... of woodland (the peninsula hill): sparser, it is huge
    scrubBushArea: 500,     // one bush per this many square metres of scrub
    tile: 500,              // trees, lamps and cars are grouped in tiles this many metres wide, so tiles off screen are skipped
    roofProps: [0, 3],      // per flat roof
    streetCars: 0.35,       // chance of a parked car every 6 m along a residential street
    pedestrians: 400,
    strollers: 300,         // more people walking along the lakeside promenade
    lotFill: 0.45,          // share of car-park spaces taken (car parks without mapped aisles)
    aisleFill: 0.8,         // share of bays taken along mapped parking aisles
    lotTreeEvery: 8,        // metres between trees in the rows between parking bays
    maxTrees: 16000, maxLamps: 3000, maxCars: 2500
  },

  // ---- moods: night (the main look) and day ----
  moods: {
    night: {
      background: '#070a17',
      ambient: ['#4a5c9a', 1.6],
      sun: ['#9db0ff', 1.8], sunDir: [-0.45, 1, 0.3],
      exposure: 1.5,            // lift before the palette snap, so dark tones keep several steps
      windowGlow: 1.0, lamps: 1.0, glass: '#1c2a4a', windowLit: '#f5c66b',
      water: '#0e1c42', waterShallow: '#17305c', waterFoam: '#566f9e', waterGlint: '#bccbe2', waterReeds: '#12283a',
      // deep navy, slate blue, asphalt grey, dark green, warm window yellow, lamp white, a few accents
      palette: [
        '#070a17', '#0d1430', '#162047', '#20305e', '#2c4275',
        '#3e5689', '#566f9e', '#7088b3', '#93a8cc', '#bccbe2',
        '#15171e', '#20232c', '#2c303b', '#3b404d', '#50566a',
        '#0c1f17', '#143023', '#1f4430', '#2e5c3c', '#44784b',
        '#3a2614', '#6b4520', '#a8702e', '#d9a04a', '#f5c66b', '#ffe4a1',
        '#fff7e6', '#e8ecf5',
        '#6e2430', '#a04a2c', '#5b3d78', '#2f6b6e'
      ],
      outline: '#05070f'
    },
    day: {
      background: '#cfc6b3',    // a warm haze: the map fades into it past the edge
      ambient: ['#fff4e2', 1.3],
      sun: ['#fff0d6', 2.3], sunDir: [-0.5, 1, 0.35],
      exposure: 1.1,
      windowGlow: 0.0, lamps: 0.0, glass: '#5d7488', windowLit: '#f5c66b',
      water: '#1d4750', waterShallow: '#2a6068', waterFoam: '#9cc4bc', waterGlint: '#e8f0ea', waterReeds: '#2f5a50',
      // from the aerial view: terracotta roofs, sand and plaster, olive-brown dry hills, greens, the teal lake
      palette: [
        '#241e1c', '#3a3330', '#55504b', '#6e6a66', '#8c8883', '#aca69d', '#cbc4b8', '#e8e2d6',
        '#7a3e2e', '#9a4f39', '#b9664a', '#d08a68',
        '#a8916c', '#c4ab84', '#dcc8a4', '#f4ecdc',
        '#5e5a3c', '#7d7550', '#9c9068',
        '#26381f', '#35502a', '#4b6a35', '#6a8a45', '#8aa85a',
        '#143238', '#1d4750', '#2a6068', '#4a8a8c', '#9cc4bc',
        '#5d7488', '#f5c66b', '#3e5689'
      ],
      outline: '#2a221e'
    }
  },

  // plaster colours for walls, flat-roof colours, car colours (picked per object by its id)
  walls: ['#c9c2b8', '#b8b2a8', '#d6cbb8', '#a9a39c', '#c2b39f', '#9aa3ad', '#d1c7b0', '#b9aa98', '#cfc9c0', '#ad9e8e'],
  roofs: ['#5f5c63', '#6d6a70', '#575b66', '#74706b'],                      // at night
  roofsDay: ['#a4513b', '#b5603f', '#94472f', '#bf6d4b', '#a85a42', '#8f8a84', '#a29c94'],   // by day: tiles, and some concrete
  cars: ['#8c2b2b', '#c0603a', '#5b3d78', '#2f6b6e', '#d9d6cf', '#2c303b', '#a8702e', '#3e5689'],
  people: ['#a04a2c', '#3e5689', '#d9d6cf', '#6e2430', '#44784b', '#5b3d78', '#d9a04a'],

  // surface colours by mood (tints.js switches them with day and night)
  surfaces: {
    night: {
      slab: '#3a3d47', residential: '#353842', asphalt: '#1d1f26', parking: '#3b404d', aisle: '#2c2f38',
      park: '#2e5c3c', forest: '#1f4430', scrub: '#2b3b24', grass: '#2f5535', farm: '#34422a', pitch: '#3f7a46',
      sidewalk: '#7d8aa6', sidewalkGrout: '#4d5670', foot: '#8f8a86', footGrout: '#5e5955', curb: '#a9b2c4', stream: '#0e1c42',
      theatreStone: '#bccbe2', theatreFloor: '#93a8cc', acUnit: '#bccbe2', tank: '#e8ecf5', mast: '#50566a', cabin: '#1c2a4a', pole: '#2c303b',
      leaf: '#7a8a80',         // tree crowns and reeds: their greens, darkened for the night
      lawn: '#2f5535', quay: '#7d8aa6', bank: '#2c303b', bench: '#3a2614', boat: '#bccbe2', boatCabin: '#1c2a4a'
    },
    day: {
      slab: '#9a8e70', residential: '#aaa08a', asphalt: '#6e6a66', parking: '#8f8a82', aisle: '#7d7872',
      park: '#5b7a3a', forest: '#3a5530', scrub: '#7d7550', grass: '#6a8a45', farm: '#ab9870', pitch: '#5c8f3e',
      sidewalk: '#c2baad', sidewalkGrout: '#9d9588', foot: '#cbbfa8', footGrout: '#a3977f', curb: '#e2dcd0', stream: '#1d4750',
      theatreStone: '#e6dccb', theatreFloor: '#c9bba2', acUnit: '#e2ddd3', tank: '#f4f1ea', mast: '#5a5652', cabin: '#3d4a55', pole: '#3a3633',
      leaf: '#ffffff',
      lawn: '#7c9c4e', quay: '#d6cfc0', bank: '#6e5c40', bench: '#8a6a48', boat: '#f1ede4', boatCabin: '#5d7488'
    }
  },
  // real heights and land cover (tools/terrain.mjs makes them, src/terrain.js reads them)
  terrain: {
    cell: 25,               // metres between height points
    smooth: 2,              // cells of smoothing: the elevation model includes roofs and treetops
    bank: 0.6,              // metres: the land is never lower than this above the lake, so the shore is a low bank
    flatShore: [35, 120],   // metres from the water: the lakeside is level this far in, then rises to the real ground
    exaggerate: 1.0,        // heights times this
    satelliteZoom: 15, satelliteScale: 4, satelliteLayer: 's2cloudless-2024_3857',
    // land cover worked out from the satellite colours, in cells of this many metres: woods are dark
    // and green, grass is green, scrub is darker than this, the rest is fields and bare ground;
    // within `shore` cells of the lake the kind is taken from further inland
    landcover: { cell: 8, woodsBelow: 42, woodsGreen: 12, grassGreen: 26, scrubBelow: 105, shore: 3, tidy: 2, tidyPasses: 2 },
    townGround: 25,         // metres round buildings where the ground is paved colour, ...
    townBlur: 4,            // ... in cells of 8 m, softened this much, so a lone house in the fields stays in the fields
    lakeside: 55,           // metres of lawn along the lake shore ...
    lawnClear: 8            // ... but not this close to a building
  },
  water: {
    mapScale: 8,            // metres per cell of the shore and lamplight maps
    shoreBlur: 2,           // cells: how far from the shore the shallows reach
    lampColor: '#ffcf80', lampStrength: 0.4, lampRadius: 10, lampBlur: 2
  },
  // the lake shore (shore.js): a stone quay where a road runs along the water, reeds elsewhere,
  // a low bank, and trees on the lakeside lawn
  shore: {
    step: 2,                // metres between points along the shore
    pierSpit: 6,            // the lake outline is pulled off a pier this close to it (see project.js)
    quayRoad: 14,           // a car road this close to the water makes the shore a stone quay
    quayMin: 30,            // metres: shorter stretches of quay or reeds take the kind round them
    reedPatch: 40,          // metres: reed beds come and go along the shore in patches about this long
    reedCover: 0.55,        // share of the natural shore with reeds
    reedDepth: [4, 14],     // metres out into the water: the reed bed is this wide
    tuftArea: 9,            // square metres of reed bed per taller clump on top
    reedWater: 16,          // metres of muddy, weedy water along the reed beds
    reeds: ['#6f8a40', '#7d9448', '#5f7a3a', '#8f9a55', '#6a8a45'],   // greens ...
    reedStraw: ['#a8a066', '#b3a86e'],                                  // ... and a little straw
    treeEvery: 11,          // metres between trees in the row along the lakeside
    treeInland: [4, 8],     // metres from the water
    lawnTrees: 0.35,        // chance of another tree further back on the lawn, at each tree of the row
    // the promenade along the town's shore: a paved walk this wide, this far in from the water (at
    // quays right after the stone edge), wherever a building is within townReach; lamps and benches along it
    promenade: { width: 4, offset: 10, quayOffset: 3.3, townReach: 220, minLength: 30, lampEvery: 20, benchEvery: 26 }
  },
  lampGlow: [2, 8],          // glow size in picture pixels, from farthest to closest zoom
  // details too small to see far out are hidden below these zooms (picture pixels per metre)
  detail: { paint: 0.375, people: 0.5, cars: 0.375, roofProps: 0.375, lampPools: 0.2, woods: 0.75, reeds: 0.375 },

  overpass: 'https://overpass-api.de/api/interpreter'
};
