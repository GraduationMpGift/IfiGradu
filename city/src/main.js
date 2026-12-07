// Boot, the area being shown, day and night, and the main loop.
import * as THREE from 'three';
// the handwriting on the memory cards: a font with real Greek letters, shipped with the page so every
// phone shows the same (the system handwriting fonts have no Greek, or a poor one)
import '@fontsource/mansalva/400.css';           // each letter set with its range: the browser fetches only Greek + Latin
import './style.css';
import { CONFIG } from './config.js';
import { AREAS, squareAt } from './areas.js';
import { loadArea, readDroppedFile, toFeatures } from './osm.js';
import { projectFeatures, projection } from './project.js';
import { buildGround } from './ground.js';
import { buildRoads } from './roads.js';
import { buildBuildings } from './buildings.js';
import { buildProps } from './props.js';
import { createCamera } from './camera.js';
import { createPixelPass } from './pixelPass.js';
import { applyTints, clearTints } from './tints.js';
import { loadTerrain, flat } from './terrain.js';
import { buildShore } from './shore.js';
import { buildPlaces } from './places.js';
import { buildTraffic } from './traffic.js';
import { createMemorySpots } from './memories.js';
import { memoryOpen } from './viewer.js';
import { createMusicPlayer } from './music.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('scene');
const status = document.getElementById('status');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);                           // sizes below are in real screen pixels already
renderer.info.autoReset = false;                     // count whole frames (scene + pixel pass), reset in the loop

const spots = createMemorySpots();                  // the yellow marks over the memories
createMusicPlayer();                                 // the music player, top right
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
  parts.places.setZoom(ppm);
  parts.traffic.setZoom(ppm);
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
  const places = buildPlaces(world, ground, roads);
  world.blocked = places.blocked;                    // no trees on the café terraces
  world.gardens = surface.gardens;                   // garden trees between the houses
  const props = buildProps(world, roads, buildings.roofSpots, mood, ground,
    { trees: shore.trees, lamps: shore.lamps.concat(places.lamps), walks: shore.walks.concat(places.walks), isWet: shore.isWet });   // the square by the café has lamps and walkers too
  surface.setLights(props.lamps);                    // lamplight on the water
  surface.setReeds(shore.reedLines);                 // muddy water along the reed beds
  const traffic = buildTraffic(world, ground);       // cars driving round, lights on at night
  root.add(surface.group, roads.group, buildings.group, shore.group, places.group, props.group, traffic.group);
  spots.setGround(ground.heightAt);
  scene.add(root);
  parts = { root, ground: surface, roads, buildings, shore, places, props, traffic };
  zoomed();
  rig.setBounds(world.bounds);
  pass.setMap(world.bounds);                         // the picture fades past these edges
  // map building: &x=..&z=.. looks at that point (metres from the middle), &zoom=.. picks a zoom step
  if (params.has('x') && params.has('z')) rig.lookAt(+params.get('x'), +params.get('z'), ground.heightAt(+params.get('x'), +params.get('z')));
  if (params.has('zoom')) rig.zoomTo(+params.get('zoom'));
  if (params.has('turn')) rig.turn(+params.get('turn'));      // &turn=1..3: quarter turns, as with E
  applyMood();
  const info = `${world.buildings.length} buildings, ${world.roads.length} street pieces, ${props.counts.trees} trees, ` +
    `${props.counts.lamps} lamps, ${roads.crosswalks} crosswalks, ${props.counts.cars} cars, ${props.counts.people} people, ${shore.counts.reeds} reeds, ${Math.round(shore.counts.quay)} m of quay, ${Math.round(shore.counts.promenade)} m of promenade`;
  console.log(info);
  // what is on the map, shown in the contributors window; after a frame has been drawn, what it cost
  document.getElementById('stats').textContent = info;
  setTimeout(() => {
    const r = renderer.info.render;
    const text = `${info} · ${r.calls} draw calls, ${(r.triangles / 1000).toFixed(0)}k triangles`;
    document.getElementById('stats').textContent = text;
    console.log(text);
  }, 500);
  say('');
  // dev checks for screenshots: &credits opens the contributors window, &mouse=x,y puts the mouse there
  if (import.meta.env.DEV && params.has('credits')) openCredits(true);
  if (import.meta.env.DEV && params.has('memory')) spots.open(params.get('memory'), +(params.get('photo') ?? 0));   // &memory=01 opens that memory, &photo=2 its 2nd up close
  if (import.meta.env.DEV && params.has('mouse')) {
    const [mx, my] = params.get('mouse').split(',').map(Number);
    setTimeout(() => canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: mx, clientY: my, pointerType: 'mouse' })), 300);
  }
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
  else if (b.id === 'credits') openCredits(true);
});
window.addEventListener('keydown', (e) => {
  if (memoryOpen()) return;                         // the memory window has the keys
  const k = e.key.toLowerCase();
  if (k === 'n') { moodName = moodName === 'night' ? 'day' : 'night'; applyMood(); }
  else if (k === 'd') document.getElementById('dither').classList.toggle('on', pass.toggleDither());
  else if (k === 'p') pixel = !pixel;
  else if (k === 'escape') openCredits(false);
  else if (k === 'c' && where.hidden === false) navigator.clipboard?.writeText(where.dataset.url).catch(() => {});
});

// ---- the contributors window ----
const credits = document.getElementById('contributors');
function openCredits(on) { credits.hidden = !on; if (on) document.getElementById('close').focus(); }
document.getElementById('close').addEventListener('click', () => openCredits(false));
credits.addEventListener('click', (e) => { if (e.target === credits) openCredits(false); });   // a click outside the window

// ---- map coordinates next to the mouse ----
// x and z are metres from the middle of the map (east and south), the same numbers the page takes
// as ?x=..&z=..; then the grid square and latitude/longitude. C copies a link to the spot.
const where = document.getElementById('where'), ndc = new THREE.Vector3(), ray = new THREE.Vector3(), dirV = new THREE.Vector3();
function groundAt(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1, -1);
  ray.copy(ndc).unproject(rig.camera);
  rig.camera.getWorldDirection(dirV);
  // the ray meets the hilly ground: meet a level plane, look up the ground's height there, again
  let y = 0, x = 0, z = 0;
  for (let i = 0; i < 6; i++) {
    const t = (y - ray.y) / dirV.y;
    x = ray.x + dirV.x * t; z = ray.z + dirV.z * t;
    y = terrain.heightAt(x, z);
  }
  return { x, z, y };
}
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const p = groundAt(e.clientX, e.clientY), ll = projection(AREAS[areaId].box).toLL(p.x, p.z);
  const zooms = CONFIG.camera.zooms, ppm = rig.pixelsPerMetre;
  const step = zooms.reduce((best, z, i) => (Math.abs(z - ppm) < Math.abs(zooms[best] - ppm) ? i : best), 0);
  where.textContent = `x ${Math.round(p.x)}  z ${Math.round(p.z)}  · ${squareAt(ll.lat, ll.lon)} · ${ll.lat.toFixed(5)}, ${ll.lon.toFixed(5)}`;
  where.dataset.url = `${location.origin}${location.pathname}?x=${Math.round(p.x)}&z=${Math.round(p.z)}&zoom=${step}&mood=${moodName}`;
  where.hidden = false;
  const w = where.offsetWidth, h = where.offsetHeight;
  where.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - w - 4)}px, ${Math.min(e.clientY + 18, innerHeight - h - 4)}px)`;
});
canvas.addEventListener('pointerleave', () => { where.hidden = true; });
if (import.meta.env.DEV) {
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
  if (parts) { parts.ground.update(t); parts.props.update(dt); parts.places.update(dt); parts.traffic.update(dt); }
  rig.update(dt);
  const zs = CONFIG.camera.zooms;
  spots.update(rig.camera, Math.log(rig.pixelsPerMetre / zs[0]) / Math.log(zs[zs.length - 1] / zs[0]));
  if (pixel) pass.render(scene, rig.camera, t);
  else { renderer.setRenderTarget(null); renderer.render(scene, rig.camera); }
});

applyMood();
showArea(areaId);
