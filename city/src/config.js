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
    ditherAmount: 0.06
  },
  camera: {
    pitch: 35.264,          // true 2:1 isometric: atan(1 / sqrt 2)
    yaw: 45,                // first view; Q and E turn it in 90 degree steps
    turnTime: 0.25,         // seconds for a 90 degree turn
    // zoom steps, in picture pixels per metre; fixed steps keep the pixels crisp
    zooms: [0.375, 0.5, 0.75, 1, 1.5, 2, 3, 4],
    startZoom: 5,
    pinchStep: 1.35         // fingers must spread by this much for one zoom step
  },
  // ---- world ----
  storey: 3.2,              // metres per floor
  randomHeight: [6, 15],    // metres, for buildings with no height or floors in OpenStreetMap
  parapet: 0.6,
  window: { bay: 2.6, lit: [0.4, 0.6] },   // window spacing along a wall; share of lit windows, by building
  roads: {
    // carriageway width in metres by highway type; sidewalks are added outside these
    width: {
      motorway: 14, trunk: 12, primary: 12, secondary: 10, tertiary: 8, unclassified: 7, residential: 7,
      living_street: 5, service: 4, road: 6,
      pedestrian: 5, footway: 2, path: 1.6, steps: 2, cycleway: 2, track: 3, bridleway: 2, corridor: 2
    },
    sidewalk: 2.4,          // on each side of car roads (not service roads)
    curb: 0.25,
    dash: [2, 3],           // centre line: metres painted, metres gap
    junctionClear: 3,       // no centre line this far past the edge of a crossing road
    crosswalkGap: 2,        // from the edge of the crossing road to the crosswalk
    crosswalkDepth: 3       // how long the stripes are, along the road
  },
  props: {
    lampEvery: 25,
    roadTreeEvery: 15,      // along primary roads
    parkTreeArea: 70,       // one tree per this many square metres of park
    roofProps: [0, 3],      // per flat roof
    streetCars: 0.35,       // chance of a parked car every 6 m along a residential street
    pedestrians: 140,
    lotFill: 0.45,          // share of car-park spaces taken
    maxTrees: 2500, maxLamps: 1400, maxCars: 600
  },

  // ---- moods: night (the main look) and day ----
  moods: {
    night: {
      background: '#070a17',
      ambient: ['#4a5c9a', 1.6],
      sun: ['#9db0ff', 1.8], sunDir: [-0.45, 1, 0.3],
      exposure: 1.5,            // lift before the palette snap, so dark tones keep several steps
      windowGlow: 1.0, lamps: 1.0, glass: '#1c2a4a', windowLit: '#f5c66b',
      water: '#0f1d3c', waterGlint: '#3e5a96',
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
      background: '#9cc3e6',
      ambient: ['#ffffff', 1.0],
      sun: ['#fff0d0', 2.2], sunDir: [-0.5, 1, 0.35],
      exposure: 1.0,
      windowGlow: 0.0, lamps: 0.0, glass: '#4f6f99', windowLit: '#f5c66b',
      water: '#3f6fa3', waterGlint: '#9cc3e6',
      palette: [
        '#1e2433', '#2f3747', '#454f63', '#626d82', '#8792a6', '#b0b9c9', '#d9dee6', '#f4f5f7',
        '#24324f', '#2f4f7a', '#3f6fa3', '#5a92c7', '#86b8e0',
        '#1f3a1e', '#2f5a2a', '#47803a', '#6aa350', '#9cc46e',
        '#5a3a2a', '#8a5a3a', '#b5805a', '#d9ab80', '#f0d2b0', '#f7e8d0',
        '#8c3a2a', '#b8553a', '#f5c66b', '#ffe4a1',
        '#6e2430', '#5b3d78', '#2f6b6e', '#c06a30'
      ],
      outline: '#1e2433'
    }
  },

  // plaster colours for walls, flat-roof colours, car colours (picked per object by its id)
  walls: ['#c9c2b8', '#b8b2a8', '#d6cbb8', '#a9a39c', '#c2b39f', '#9aa3ad', '#d1c7b0', '#b9aa98', '#cfc9c0', '#ad9e8e'],
  roofs: ['#5f5c63', '#6d6a70', '#575b66', '#74706b'],
  cars: ['#8c2b2b', '#c0603a', '#5b3d78', '#2f6b6e', '#d9d6cf', '#2c303b', '#a8702e', '#3e5689'],
  people: ['#a04a2c', '#3e5689', '#d9d6cf', '#6e2430', '#44784b', '#5b3d78', '#d9a04a'],

  ground: { slab: '#3a3d47', residential: '#353842', side: '#3a2f2a', asphalt: '#1d1f26' },
  lampGlow: [3, 10],          // glow size in picture pixels, from farthest to closest zoom

  overpass: 'https://overpass-api.de/api/interpreter'
};
