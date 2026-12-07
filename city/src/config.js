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
    // past the map's edge the town sinks into a sea of drifting cloud (the mood's fog colours).
    // The fog thickens from this many metres inside the edge (only the most ragged banks reach the
    // edge itself) and covers everything this far outside (less than the surroundings, so the end
    // of the land is never seen); wobble: how ragged the banks are (0 a straight line, 1 very ragged)
    edgeFade: { inside: 350, outside: 1000, wobble: 0.7 },
    // the clouds: metres across a cloud, metres per second they drift (east, south), and how much
    // slower the low layer and the stars move than the map when it is dragged, and how much faster
    // the high layer (so they read as far below and near)
    clouds: { size: 520, wind: [7, 3], parallax: { low: 0.3, high: 0.15, stars: 0.65 } }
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
  // open-air theatres (as in the aerial photo of the one in the Ολυμπιακής Φλόγας park): radii are
  // shares of the mapped outline's radius; the seats are arcs open towards openTo (degrees from east
  // towards south: 90 = south, 180 = west), opening degrees wide
  theatre: {
    stage: 0.42, rim: 0.47, rimHeight: 0.35, seats: [0.5, 0.82], tiers: 3, tierHeight: 0.4, gap: 0.12,
    outer: [0.9, 0.97], outerShort: 12, opening: 100, openTo: 155,
    paving: '#f4f1ea', joints: '#c9c2b8'
  },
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
    crosswalkDepth: 3,      // how long the stripes are, along the road
    crosswalkSpacing: 80,   // metres: no crosswalk this close to another
    crosswalkTown: 30,      // metres: crosswalks only where a building is this close
    lampClear: 3            // metres: street lamps stay this far off the asphalt of other streets (out of crossroads)
  },
  props: {
    lampEvery: 25,
    parkLampEvery: 18,      // metres between lamps along the paths through parks (alternate sides)
    theatreLamps: 6,        // lamps in a ring round an open-air theatre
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
    maxTrees: 16000, maxLamps: 3000, maxCars: 2500,
    shoreMargin: 2          // metres: trees stay this far from the water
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
        '#6e2430', '#a04a2c', '#5b3d78', '#2f6b6e',
        '#7dff6a', '#2fae4a',     // the café's little green lights
        '#b8332c',                // and its red awning
        '#ff3fd0', '#3fe0ff', '#ff3b3b', '#a04aff'   // the club's neon
      ],
      outline: '#05070f',
      // the sea of cloud past the map's edge: the gaps between clouds, thin mist and cloud of the
      // low layer, the high clouds, their moonlit rims, shadows and undersides; stars twinkle in
      // the gaps (stars: how many, 0 none); birds glide over the clouds (birds: how many, 0 none)
      fog: {
        gap: '#070a17', mist: '#11141f', low: '#1b1f2e', high: '#2a3045', light: '#4d5675', shade: '#0b0d17',
        star: '#bccbe2', starWarm: '#ffe4a1', stars: 1, bird: '#05070f', birds: 0
      }
    },
    day: {
      background: '#d3cab7',    // a warm haze (the fog colours draw clouds over it past the edge)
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
        '#5d7488', '#f5c66b', '#3e5689',
        '#7dff6a', '#2fae4a', '#b8332c', '#5b2a3e'   // the café's green lights, its red awning, the purple-leaved trees
      ],
      outline: '#2a221e',
      // a warm haze with white clouds lit from the sun's side, and a few birds; no stars by day
      fog: {
        gap: '#d3cab7', mist: '#ddd5c4', low: '#e7e0d2', high: '#f3eee4', light: '#fffcf5', shade: '#c4bba7',
        star: '#ffffff', starWarm: '#ffffff', stars: 0, bird: '#55504b', birds: 1
      }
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
      park: '#2e5c3c', forest: '#1f4430', scrub: '#2b3b24', grass: '#2f5535', farm: '#34422a', farmAlt: '#3c4a2e', pitch: '#3f7a46',
      sidewalk: '#7d8aa6', sidewalkGrout: '#4d5670', foot: '#8f8a86', footGrout: '#5e5955', curb: '#a9b2c4', stream: '#0e1c42',
      theatreStone: '#bccbe2', theatreFloor: '#93a8cc', acUnit: '#bccbe2', tank: '#e8ecf5', mast: '#50566a', cabin: '#1c2a4a', pole: '#2c303b',
      leaf: '#7a8a80',         // tree crowns and reeds: their greens, darkened for the night
      lawn: '#2f5535', quay: '#7d8aa6', bank: '#2c303b', bench: '#3a2614', boat: '#bccbe2', boatCabin: '#1c2a4a',
      // gardens between the houses (gardens.js)
      garden: '#2f5535', orchard: '#24472f', veg: '#2e5c3c', soil: '#3d3530', yard: '#454a58', yardGrout: '#30343f', hedge: '#173422', gardenWall: '#5a6072'
    },
    day: {
      slab: '#9a8e70', residential: '#aaa08a', asphalt: '#6e6a66', parking: '#8f8a82', aisle: '#7d7872',
      park: '#5b7a3a', forest: '#3a5530', scrub: '#7d7550', grass: '#6a8a45', farm: '#ab9870', farmAlt: '#c4ab84', pitch: '#5c8f3e',
      sidewalk: '#c2baad', sidewalkGrout: '#9d9588', foot: '#cbbfa8', footGrout: '#a3977f', curb: '#e2dcd0', stream: '#1d4750',
      theatreStone: '#e6dccb', theatreFloor: '#c9bba2', acUnit: '#e2ddd3', tank: '#f4f1ea', mast: '#5a5652', cabin: '#3d4a55', pole: '#3a3633',
      leaf: '#ffffff',
      lawn: '#7c9c4e', quay: '#d6cfc0', bank: '#6e5c40', bench: '#8a6a48', boat: '#f1ede4', boatCabin: '#5d7488',
      garden: '#7c9c4e', orchard: '#5f7f3e', veg: '#6a8a45', soil: '#9c8462', yard: '#bdb2a0', yardGrout: '#9d9588', hedge: '#35502a', gardenWall: '#dcd3c2'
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
    lawnClear: 8,           // ... but not this close to a building
    // the land cover is not one flat colour: soft patches of a second shade, about patch metres
    // across, over 1 - patchShare of it; and on scrub a bush (bushSize metres round) in bushes of
    // the cells bushCell metres wide
    land: { patch: 22, patchShare: 0.6, bushCell: 4, bushes: 0.3, bushSize: 0.9 }
  },
  // gardens and yards between the houses (gardens.js): the town's ground cut into plots
  gardens: {
    plot: 14,               // metres: about how wide a plot is
    edge: 0.35,             // metres: half the width of a hedge or low wall between plots (at least a pixel)
    // the user wanted the gardens as one thing: all lawn, no borders, no yards. Raise these to bring
    // back the patchwork of hedges and walls, tiled yards, orchards, vegetable rows and bare earth.
    borders: { hedge: 0, wall: 0 },   // share of borders that are hedges, low walls; between the rest, nothing
    yard: [0, 0],           // share of plots that are tiled yards, plus this much more right by the houses
    kinds: { lawn: 1, orchard: 0, veg: 0 },            // of the other plots; the rest is bare earth
    farOut: 6,              // metres per picture pixel (the long way, the view squashes the ground): further out, plain paving instead of plots
    treeStep: 5,            // metres between the places a garden tree may stand (orchards are in rows this far apart)
    trees: [0.05, 0.22, 0.85, 0, 0.06],   // chance of a tree at each place, by kind: yard, lawn, orchard, veg, earth
    maxTrees: 20000,
    leaves: ['#5e8c4a', '#6a9a4f', '#4f7f46', '#7a9a4a', '#46743f']
  },
  // light traffic (traffic.js): cars driving the streets, with their lights on at night
  traffic: {
    cars: 70,
    weight: { trunk: 5, primary: 5, secondary: 4, tertiary: 3, unclassified: 1.5, residential: 1, living_street: 0.5, road: 1 },   // more cars on busier streets; none on service roads
    speed: [3.5, 6],        // metres a second (13 to 22 km/h)
    laneMax: 1.8,           // metres right of the middle of the street, at most
    cabin: '#2c303b',
    headlight: '#fff2c8', taillight: '#ff3b3b', headSize: 6, tailSize: 4,   // glow sizes in picture pixels
    beam: [3.6, 11], beamOpacity: 0.45   // the pool of light on the road ahead: metres wide and long
  },
  // the round fountain (fountain.js), after its photo
  fountain: {
    radius: 5, wall: 0.7, rim: 0.3,   // metres: the basin, its wall's height, the blue rim's width
    plaza: 3.5, band: '#c0604a', bandWidth: 0.5, bandOut: 1.6,   // the paved circle round it, and its red band
    pathWidth: 2, pathReach: 30,      // a path to the nearest footpath, if one is this close
    jet: 3.2, smallJet: 0.5, smallJets: 6, drops: 70, flow: 0.06,
    paving: '#e2dcd0', joints: '#c9c2b8', stone: '#a8916c', stoneJoint: '#7d6a50', blue: '#3e7fc4',
    water: '#7fd0d4', ripple: '#c6eef0', spray: '#f4f9fb', nightWater: '#1d5a72', nightGlow: '#6fd6ff'
  },
  // the memory spots (memories.js, viewer.js); the spots themselves are in public/memories/spots.json
  memories: {
    polaroids: 3,           // photos or videos per memory (a memory.json can say "count" to change it)
    perPage: 3,             // polaroids on the card at once; with more, the card's arrows turn to the next ones
    scale: [0.7, 1.3],      // size of the floating "!", from the farthest zoom to the closest
    lift: 8,                // metres it floats over its spot (its shadow stays on the ground), so the place shows
    colours: { outline: '#3a2614', yellow: '#ffd23f', shade: '#e0a020', shine: '#fff7c2' }
  },
  // the corner bakery with its terrace (bakery.js), after the photo of Υφαντίδης
  bakery: {
    wallSlack: 2,           // metres: of the walls this much further than the nearest, the longest gets the terrace
    height: 3.4, wrap: 9,   // metres: the shop floor's height; how far the shop windows go round the corner
    terrace: 3.8, deck: 0.15, roofHeight: 2.8, fence: 1.0, postEvery: 3.5, flowerEvery: 1.6, balcony: 1.3, awning: 1.3,
    front: {
      plaster: '#ecebe6', frame: '#8a8a52', fascia: '#e8e2d6', glass: '#46545a', shine: '#a9c2c8', handle: '#c9c2b8',
      counter: '#5a4632', counterLit: '#a8702e', lit: '#f5c66b',
      pastries: ['#d9a04a', '#a8702e', '#f4ecdc', '#7a3e2e', '#e8c84a', '#b9664a']
    },
    sign: { box: '#3a3d42', edge: '#5a5e66', white: '#f4f1ea' },
    steel: '#3a3d42', post: '#5a5e66', white: '#ecebe6', railing: '#d9d6cf', awningGrey: '#9a9894',
    roofGlass: '#bccbe2', roofOpacity: 0.22, wood: '#8a6a48', woodJoint: '#6b4f34', table: '#5a5652',
    chairs: ['#ffd23f', '#e8c84a', '#ffd23f', '#a8a040'],   // yellow and olive, as at the real one
    flowerBox: '#e8c84a', leaves: '#44784b', flowers: '#ffd23f', scooter: '#26272b',
    lampShade: '#26272b', lampGlow: '#ffcf80',
    busy: 0.6               // share of chairs with someone sitting
  },
    // the shopping street (street.js), after the photo of Ερμού
  street: {
    reach: 4,               // metres: walls this close to the street's edge get shopfronts
    unit: 4.5, height: 3.4, // metres: about how wide one shop is; how high the shopfront picture goes
    brick: '#9a4f39', brickWidth: 0.35, brickInset: 0.7,   // the red brick lines, this far in from the street's edges
    plaster: ['#ecebe6', '#e8e2d6', '#d9d6cf', '#dcc8a4', '#cbc4b8'],
    signs: ['#7a3e2e', '#2f5d4a', '#26272b', '#3e5689', '#b8332c', '#5b3d78', '#2f6b6e'],
    goods: ['#b8332c', '#3e5689', '#d9a04a', '#44784b', '#e8e2d6', '#5b3d78', '#26272b'],
    frame: '#3a3a3e', glass: '#5d7488', inside: '#46545a', lit: '#f5c66b', shine: '#a9c2c8', kick: '#3a3a3e',
    awnings: 0.45, awningDepth: 1.2, awningColours: ['#b8332c', '#8c8883', '#e8e2d6', '#2f6b6e', '#8c2b2b'],
    bladeSigns: 0.35,       // share of shops with a sign hanging out over the street
    lightsEvery: 7, lightHeight: 5.2, bulbEvery: 0.9, bulb: '#ffe4a1',    // the strings of lights across the street
    clubClear: 3,           // metres: no shopfront on a wall this close to a club (club.js), no light strings near it
    walkers: 22, walkSpeed: [0.6, 1.3],   // metres a second
    browse: 0.2             // chance a second that someone walking by the windows stops to look
  },
  // the night club (club.js)
  club: {
    name: 'CLUB',
    wallSlack: 2,           // metres: of the walls this much further than the nearest, the longest is the club's
    width: 8, height: 3.6,  // metres of frontage and its height
    facade: '#15171e', door: '#2a1838', doorFrame: '#3a3633', posterFrame: '#26272b', posters: ['#b8332c', '#3e5689', '#d9a04a', '#5b3d78', '#2f6b6e'],
    neonPieces: 10, neonOff: '#3a3d47', hueSpeed: 0.12,   // colour turns a second
    beams: 4, beamGap: 2.2, beamLength: 40, beamSpread: 1.3, beamOpacity: 0.5,   // the beams fade out along their length
    tilt: [12, 72],         // degrees from straight up: the beams go up and down between these
    beamSpeed: 0.9, sweep: 0.7, sweepSpeed: 0.35,
    queue: 10, queueGap: 0.75, queueOut: 1.0,   // people, metres apart, metres out from the wall
    admitEvery: [3, 8],     // seconds between letting someone in
    walkSpeed: 1.1,
    post: '#d9a04a', rope: '#b8332c', bouncer: '#15171e'
  },
  // the café (places.js), after the photo of Σουλάτσο
  cafe: {
    depth: 0.6, height: 4.0, // metres: the shopfront set into the block's ground floor, and that floor's height
    balcony: 1.4,           // metres the first-floor balconies stand out over it
    awningDepth: 3.8, canopyDepth: 3.6,
    terrace: 5.8,           // metres of the café's sidewalk (the tables stand under the awning) out to the curb
    verge: 2.6,             // then the grass strip with plane trees and benches ...
    walk: 4.4,              // ... and the flagstone walk through the square
    reach: 45,              // metres the strips run along the block each way past the café, at most
    treeEvery: 7, parkTreeEvery: 9, purple: 0.6,   // trees on the strip; on the park side, the share that is purple
    lampEvery: 18,
    front: {
      plaster: '#ecebe6', fascia: '#2f5d4a', frame: '#26272b', handle: '#c9c2b8', kick: '#3a3a3e',
      stone: '#a39e95', stoneJoint: '#86817a',
      glass: '#6f8a94', inside: '#46545a', chair: '#b8332c', shine: '#a9c2c8',
      lit: '#f5c66b', brickLit: '#a04a2c', lamp: '#fff7e6', chairLit: '#6e2430'
    },
    frontGlow: '#ffffff',   // the shopfront lights itself at night
    coping: '#e4ddcc', awning: '#b8332c', awningEdge: '#8c2b2b', canopyGlass: '#3f8f7a', steel: '#26272b',
    turf: '#4f8a4a',        // green artificial grass under the awning
    sign: { band: '#2f7a45', rim: '#3a3633', white: '#f4f1ea', red: '#b8332c', green: '#2f7a45' },
    flags: { size: 4, joint: '#6e6a66', stones: ['#aca69d', '#9c968d', '#b8b2a8', '#8c8883', '#a39e95'] },   // size: metres the picture covers
    table: '#7a4a2a', trunk: '#5a4632', planeTrunk: '#bdb4a2',
    planeLeaves: ['#5e8c4a', '#6a9a4f', '#4f7f46'], purpleLeaves: ['#5b2a3e', '#6e2f45'],
    bikes: ['#8c2b2b', '#26272b', '#d9d6cf'],
    toy: { house: '#e8d28a', roof: '#44784b', stripes: ['#b8332c', '#f4f1ea', '#3e5689', '#d9a04a'] },
    waiter: '#f1ede4',
    chairs: ['#b8332c', '#b8332c', '#b8332c', '#8c8883', '#e8e4dc'],   // mostly red, some grey and white, as at the real one
    bulb: '#7dff6a', bulbGlow: '#2fae4a', lanternGlow: '#ffcf80', pool: '#ffcf80',
    bulbEvery: 0.6,         // metres between the little lights on a string
    busy: 0.5,              // share of chairs and stools with someone sitting
    waiterSpeed: 1.3        // metres a second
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
