// Boot, the area being shown, day and night, and the main loop.
import * as THREE from 'three';
import './style.css';
import { CONFIG } from './config.js';
import { AREAS } from './areas.js';
import { loadArea, fetchOverpass, readDroppedFile, toFeatures } from './osm.js';
import { projectFeatures } from './project.js';
import { buildGround } from './ground.js';
import { buildRoads } from './roads.js';
import { buildBuildings } from './buildings.js';
import { buildProps } from './props.js';
import { createCamera } from './camera.js';
import { createPixelPass } from './pixelPass.js';
import { applyTints, clearTints } from './tints.js';
import { loadTerrain, flat } from './terrain.js';
import { buildShore } from './shore.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('scene');
const status = document.getElementById('status');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);                           // sizes below are in real screen pixels already
renderer.info.autoReset = false;                     // count whole frames (scene + pixel pass), reset in the loop

const scene = new THREE.Scene();
const ambient = new THREE.AmbientLight();
const sun = new THREE.DirectionalLight();
scene.add(ambient, sun, sun.target);

const rig = createCamera(canvas);
const zoomed = () => {
  if (!parts) return;
  const z = CONFIG.camera.zooms, ppm = rig.pixelsPerMetre;
  parts.props.setZoom(Math.log(ppm / z[0]) / Math.log(z[z.length - 1] / z[0]), ppm);
  parts.roads.detail.visible = ppm >= CONFIG.detail.paint;
  parts.shore.setZoom(ppm);
};
rig.onZoom(zoomed);
const pass = createPixelPass(renderer);
let moodName = params.get('mood') === 'day' ? 'day' : 'night';
let pixel = params.get('pixel') !== '0';
let areaId = AREAS[params.get('area')] ? params.get('area') : Object.keys(AREAS)[0];
let parts = null;

const say = (text) => { status.textContent = text; status.hidden = !text; };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const W = Math.round(window.innerWidth * dpr), H = Math.round(window.innerHeight * dpr);
  renderer.setSize(W, H, false);
  const low = pass.resize(W, H);
  rig.setLowRes(low.w, low.h);
}
window.addEventListener('resize', resize);
resize();

function applyMood() {
  const m = CONFIG.moods[moodName];
  scene.background = new THREE.Color(m.background);
  ambient.color.set(m.ambient[0]); ambient.intensity = m.ambient[1];
  sun.color.set(m.sun[0]); sun.intensity = m.sun[1];
  sun.position.set(...m.sunDir).multiplyScalar(100);
  pass.setMood(m);
  applyTints(moodName);
  if (parts) for (const p of Object.values(parts)) p.setMood?.(m, moodName);
  document.body.dataset.mood = moodName;
}

function dispose(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material ?? [])) { m.map?.dispose(); m.dispose(); }
  });
  root.removeFromParent();
}

// Build one area from Overpass-style data and a box of latitude/longitude. The terrain (heights and
// land cover) belongs to the baked map; a dropped file or a live fetch is shown flat.
let terrain = flat();
function show(data, box, ground = terrain) {
  const t0 = performance.now();
  if (parts) dispose(parts.root);
  clearTints();
  const world = projectFeatures(toFeatures(data), box);
  const mood = CONFIG.moods[moodName];
  const root = new THREE.Group();
  const surface = buildGround(world, mood, ground);
  const roads = buildRoads(world, ground);
  const buildings = buildBuildings(world, mood, ground);
  const shore = buildShore(world, roads, ground);
  const props = buildProps(world, roads, buildings.roofSpots, mood, ground, shore);
  surface.setLights(props.lamps);                    // lamplight on the water
  surface.setReeds(shore.reedLines);                 // muddy water along the reed beds
  root.add(surface.group, roads.group, buildings.group, shore.group, props.group);
  scene.add(root);
  parts = { root, ground: surface, roads, buildings, shore, props };
  zoomed();
  rig.setBounds(world.bounds);
  pass.setMap(world.bounds);                         // the picture fades past these edges
  // map building: &x=..&z=.. looks at that point (metres from the middle), &zoom=.. picks a zoom step
  if (params.has('x') && params.has('z')) rig.lookAt(+params.get('x'), +params.get('z'));
  if (params.has('zoom')) rig.zoomTo(+params.get('zoom'));
  applyMood();
  const info = `${world.buildings.length} buildings, ${world.roads.length} street pieces, ${props.counts.trees} trees, ` +
    `${props.counts.lamps} lamps, ${props.counts.cars} cars, ${props.counts.people} people, ${shore.counts.reeds} reeds, ${Math.round(shore.counts.quay)} m of quay, ${Math.round(shore.counts.promenade)} m of promenade (${Math.round(performance.now() - t0)} ms)`;
  console.log(info);
  if (import.meta.env.DEV) {
    document.getElementById('info').textContent = info;
    // after a frame has been drawn, add what it cost
    setTimeout(() => {
      const r = renderer.info.render;
      const text = `${info} · ${r.calls} draw calls, ${(r.triangles / 1000).toFixed(0)}k triangles`;
      document.getElementById('info').textContent = text;
      console.log(text);
    }, 500);
  }
  say('');
}

async function showArea(id) {
  areaId = id;
  for (const b of document.querySelectorAll('[data-area]')) b.classList.toggle('on', b.dataset.area === id);
  say('Φόρτωση…');
  try {
    const [data, t] = await Promise.all([loadArea(id), loadTerrain()]);
    terrain = t;
    show(data, AREAS[id].box);
  }
  catch (e) { console.error(e); say('Δεν φορτώθηκε ο χάρτης: ' + e.message); }
}

// The box of a dropped file: its own area if it has one, else the extent of its points.
function boxOf(data) {
  if (data.area?.box) return data.area.box;
  let south = 90, north = -90, west = 180, east = -180;
  const see = (p) => { if (!p) return; south = Math.min(south, p.lat); north = Math.max(north, p.lat); west = Math.min(west, p.lon); east = Math.max(east, p.lon); };
  for (const e of data.elements ?? []) { if (e.type === 'node') see(e); for (const p of e.geometry ?? []) see(p); for (const m of e.members ?? []) for (const p of m.geometry ?? []) see(p); }
  return { south, north, west, east };
}

// ---- controls ----
const ui = document.getElementById('ui');
ui.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.area) showArea(b.dataset.area);
  else if (b.id === 'left') rig.turn(-1);
  else if (b.id === 'right') rig.turn(1);
  else if (b.id === 'in') rig.zoom(1);
  else if (b.id === 'out') rig.zoom(-1);
  else if (b.id === 'mood') { moodName = moodName === 'night' ? 'day' : 'night'; applyMood(); }
  else if (b.id === 'dither') b.classList.toggle('on', pass.toggleDither());
  else if (b.id === 'live') {
    say('Overpass…');
    try { show(await fetchOverpass(AREAS[areaId].box), AREAS[areaId].box, flat()); } catch (err) { say('Overpass: ' + err.message); }
  }
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'n') { moodName = moodName === 'night' ? 'day' : 'night'; applyMood(); }
  else if (k === 'd') document.getElementById('dither').classList.toggle('on', pass.toggleDither());
  else if (k === 'p') pixel = !pixel;
});
if (import.meta.env.DEV) {
  document.getElementById('live').hidden = false;
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (!file) return;
    try { const data = await readDroppedFile(file); show(data, boxOf(data), flat()); } catch (err) { say('Αρχείο: ' + err.message); }
  });
}
document.getElementById('dither').classList.toggle('on', CONFIG.pixel.dither);

// ---- loop ----
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  renderer.info.reset();
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  if (parts) { parts.ground.update(t); parts.props.update(dt); }
  rig.update(dt);
  if (pixel) pass.render(scene, rig.camera);
  else { renderer.setRenderTarget(null); renderer.render(scene, rig.camera); }
});

applyMood();
showArea(areaId);
