// Cuts the chosen areas out of the full OpenStreetMap download into small files the page loads,
// so the published page never depends on the Overpass server.
//
//   npm run bake
// Reads   ../reference/osm/kastoria_city.json   (the whole city, Overpass JSON with geometry)
// Writes  public/data/<area>.json               (the same format, only what the area needs)
//
// Map data © OpenStreetMap contributors, ODbL.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { AREAS, wanted } from '../src/areas.js';

const SRC = new URL('../../reference/osm/kastoria_city.json', import.meta.url);
const full = JSON.parse(readFileSync(SRC, 'utf8'));
mkdirSync(new URL('../public/data/', import.meta.url), { recursive: true });

const MARGIN = 0.0006;                               // about 50 m: streets and buildings just outside still show
const pointsOf = (e) =>
  e.type === 'node' ? [e] : e.type === 'way' ? e.geometry ?? [] : (e.members ?? []).flatMap((m) => m.geometry ?? []);

for (const [id, area] of Object.entries(AREAS)) {
  const { south, west, north, east } = area.box;
  const inBox = (p) => p && p.lat >= south - MARGIN && p.lat <= north + MARGIN && p.lon >= west - MARGIN && p.lon <= east + MARGIN;
  const elements = [];
  for (const e of full.elements) {
    if (!wanted(e.tags)) continue;
    const pts = pointsOf(e);
    // the lake is one huge outline: keep it if any of it is near, the page clips it
    if (!pts.some(inBox)) continue;
    const out = { type: e.type, id: e.id, tags: e.tags };
    if (e.type === 'node') { out.lat = e.lat; out.lon = e.lon; }
    if (e.type === 'way') { out.nodes = e.nodes; out.geometry = e.geometry.map((p) => ({ lat: +p.lat.toFixed(7), lon: +p.lon.toFixed(7) })); }
    if (e.type === 'relation') {
      out.members = e.members.filter((m) => m.type === 'way' && m.geometry).map((m) => ({
        type: m.type, ref: m.ref, role: m.role, geometry: m.geometry.map((p) => (p ? { lat: +p.lat.toFixed(7), lon: +p.lon.toFixed(7) } : null))
      }));
    }
    elements.push(out);
  }
  const data = {
    version: 0.6,
    generator: 'kastoria-city bake',
    osm3s: { timestamp_osm_base: full.osm3s?.timestamp_osm_base, copyright: 'The data included in this document is from www.openstreetmap.org. The data is made available under ODbL.' },
    area: { id, ...area },
    elements
  };
  const text = JSON.stringify(data);
  writeFileSync(new URL(`../public/data/${id}.json`, import.meta.url), text);
  const count = (f) => elements.filter(f).length;
  console.log(`${id} (${area.squares}): ${elements.length} elements, ${count((e) => e.tags?.building)} buildings, ` +
    `${count((e) => e.tags?.highway && e.type === 'way')} streets and paths, ${(text.length / 1024).toFixed(0)} KB`);
}
