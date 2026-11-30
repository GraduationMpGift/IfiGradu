// Cuts the map out of the downloads into one small file the page loads, so the published page
// never depends on the Overpass server.
//
//   npm run bake
// Reads   ../reference/osm/kastoria_city.json          the whole city from OpenStreetMap (Overpass JSON with geometry)
//         ../reference/osm/surroundings.json           land cover (woods, fields, water) in a wider ring round it
//         ../reference/msbuildings/kastoria_ms.geojson Microsoft's machine-traced building outlines
// Writes  public/data/<area>.json                      Overpass format, only what the map needs
//
// Buildings: OpenStreetMap first. A Microsoft outline is added only where OpenStreetMap has no
// building (whole neighbourhoods such as ΛΥΒ and Νταηλάκη are barely mapped there). Microsoft gives
// no heights, so those get a floor count from their size, seeded by their position.
// Map data © OpenStreetMap contributors, ODbL. Building outlines © Microsoft, ODbL.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { AREAS, wanted } from '../src/areas.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const full = read('../../reference/osm/kastoria_city.json');
const around = existsSync(new URL('../../reference/osm/surroundings.json', import.meta.url)) ? read('../../reference/osm/surroundings.json') : { elements: [] };
const msPath = new URL('../../reference/msbuildings/kastoria_ms.geojson', import.meta.url);
const ms = existsSync(msPath) ? JSON.parse(readFileSync(msPath, 'utf8')).features : [];
mkdirSync(new URL('../public/data/', import.meta.url), { recursive: true });

// tags the map uses; everything else (translations, phone numbers, websites) stays out
const KEEP = /^(building|height|building:levels|building:part|highway|service|tunnel|covered|layer|area|sidewalk|oneway|lanes|junction|natural|water|waterway|landuse|leisure|amenity|theatre:type|man_made|floating|width|name|tourism|historic|shop|cuisine|source)$/;
const slim = (tags = {}) => Object.fromEntries(Object.entries(tags).filter(([k]) => KEEP.test(k)));
const ll = (p) => (p ? { lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6) } : null);
const MARGIN = 0.0006;                               // about 50 m: streets and buildings just outside still show
const AROUND = 0.03;                                 // about 2.5 km: land cover beyond the edge, seen faded
const pointsOf = (e) =>
  e.type === 'node' ? [e] : e.type === 'way' ? e.geometry ?? [] : (e.members ?? []).flatMap((m) => m.geometry ?? []);
const isCover = (t = {}) => !t.building && !t.highway && (t.natural || t.landuse || t.leisure);

function inside(lon, lat, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function seeded(n) { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

for (const [id, area] of Object.entries(AREAS)) {
  const { south, west, north, east } = area.box;
  const near = (p, m) => p && p.lat >= south - m && p.lat <= north + m && p.lon >= west - m && p.lon <= east + m;
  const elements = [], seen = new Set();
  const add = (e) => {
    if (seen.has(e.type + e.id)) return;
    seen.add(e.type + e.id);
    const out = { type: e.type, id: e.id, tags: slim(e.tags) };
    if (e.type === 'node') Object.assign(out, ll(e));
    if (e.type === 'way') { if (e.tags.highway) out.nodes = e.nodes; out.geometry = e.geometry.map(ll); }   // node ids only for junctions
    if (e.type === 'relation') {
      out.members = e.members.filter((m) => m.type === 'way' && m.geometry).map((m) => ({ type: m.type, ref: m.ref, role: m.role, geometry: m.geometry.map(ll) }));
    }
    elements.push(out);
  };
  // the city: everything wanted near the box; land cover from further out
  for (const e of full.elements) {
    if (!wanted(e.tags)) continue;
    if (pointsOf(e).some((p) => near(p, isCover(e.tags) ? AROUND : MARGIN))) add(e);
  }
  for (const e of around.elements) if (wanted(e.tags) && pointsOf(e).some((p) => near(p, AROUND))) add(e);

  // Microsoft outlines where OpenStreetMap has no building
  const osmRings = elements.filter((e) => e.tags.building && e.type === 'way').map((e) => e.geometry.map((p) => [p.lon, p.lat]));
  const CELL = 0.002, grid = new Map();
  osmRings.forEach((r, i) => {
    const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
    for (let cx = Math.floor(Math.min(...xs) / CELL); cx <= Math.floor(Math.max(...xs) / CELL); cx++)
      for (let cy = Math.floor(Math.min(...ys) / CELL); cy <= Math.floor(Math.max(...ys) / CELL); cy++) {
        const k = cx + ',' + cy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
      }
  });
  // Streets, to reject Microsoft outlines that a street runs through: in narrow streets the machine
  // tracing often merges a row of houses and the lane between them into one blob.
  const SCELL = 0.001, streets = new Map();
  for (const e of elements) {
    if (e.type !== 'way' || !e.tags.highway || e.tags.tunnel || e.tags.covered) continue;
    const g = e.geometry.filter(Boolean);
    for (let i = 0; i < g.length - 1; i++) {
      const a = g[i], b = g[i + 1], n = Math.max(1, Math.ceil(Math.hypot((b.lon - a.lon) * 84625, (b.lat - a.lat) * 111320)));
      for (let k = 0; k <= n; k++) {          // a point every metre
        const lon = a.lon + ((b.lon - a.lon) * k) / n, lat = a.lat + ((b.lat - a.lat) * k) / n;
        const key = Math.floor(lon / SCELL) + ',' + Math.floor(lat / SCELL);
        if (!streets.has(key)) streets.set(key, []);
        streets.get(key).push([lon, lat]);
      }
    }
  }
  const crossedByStreet = (ring) => {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    let inside_ = 0;
    for (let cx = Math.floor(Math.min(...xs) / SCELL); cx <= Math.floor(Math.max(...xs) / SCELL); cx++)
      for (let cy = Math.floor(Math.min(...ys) / SCELL); cy <= Math.floor(Math.max(...ys) / SCELL); cy++)
        for (const [lon, lat] of streets.get(cx + ',' + cy) ?? []) if (inside(lon, lat, ring) && ++inside_ >= 2) return true;
    return false;
  };

  let added = 0, onStreet = 0;
  for (const f of ms) {
    const ring = f.geometry.coordinates[0];
    if (!ring.some(([lon, lat]) => near({ lon, lat }, MARGIN))) continue;
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const cands = new Set();
    for (const [lon, lat] of ring.concat([[cx, cy]])) for (const i of grid.get(Math.floor(lon / CELL) + ',' + Math.floor(lat / CELL)) ?? []) cands.add(i);
    const clash = [...cands].some((i) => {
      const o = osmRings[i];
      const ox = o.reduce((s, p) => s + p[0], 0) / o.length, oy = o.reduce((s, p) => s + p[1], 0) / o.length;
      return inside(cx, cy, o) || inside(ox, oy, ring) || ring.some(([lon, lat]) => inside(lon, lat, o));
    });
    if (clash) continue;
    if (crossedByStreet(ring)) { onStreet++; continue; }
    // a stable id from the position, and floors from the size: small houses 1-2, bigger blocks 2-4
    const key = Math.round(cx * 1e6) * 31 + Math.round(cy * 1e6);
    const r = seeded(key);
    const m2 = Math.abs(ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + (p[0] * q[1] - q[0] * p[1]); }, 0) / 2) * 84625 * 111320;
    const levels = m2 < 70 ? 1 : m2 < 140 ? 1 + Math.round(r()) : m2 < 400 ? 2 + Math.round(r()) : 3 + Math.round(r());
    elements.push({
      type: 'way', id: -(Math.abs(key) % 1e12) - 1,
      tags: { building: 'yes', 'building:levels': String(levels), source: 'microsoft' },
      geometry: ring.map(([lon, lat]) => ll({ lat, lon }))
    });
    added++;
  }

  const data = {
    version: 0.6,
    generator: 'kastoria-city bake',
    osm3s: { timestamp_osm_base: full.osm3s?.timestamp_osm_base, copyright: 'Map data © OpenStreetMap contributors (ODbL). Building outlines © Microsoft (ODbL).' },
    area: { id, ...area },
    elements
  };
  const text = JSON.stringify(data);
  writeFileSync(new URL(`../public/data/${id}.json`, import.meta.url), text);
  const count = (f) => elements.filter(f).length;
  console.log(`${id} (${area.squares}): ${elements.length} elements, ${count((e) => e.tags?.building && e.tags.source !== 'microsoft')} OpenStreetMap buildings ` +
    `+ ${added} from Microsoft (${onStreet} left out: a street runs through them), ${count((e) => e.tags?.highway && e.type === 'way')} streets and paths, ${(text.length / 1024).toFixed(0)} KB`);
}
