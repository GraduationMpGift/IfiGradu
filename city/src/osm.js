// Getting OpenStreetMap data and sorting it into features (still in latitude and longitude).
// Three sources, one result:
//   loadArea(id)        the baked file in public/data (what the published page uses)
//   fetchOverpass(box)  a live query, for development; cached so reloads do not spam the server
//   readDroppedFile(f)  an .osm (XML), Overpass .json or .geojson file dropped onto the page
import { CONFIG } from './config.js';
import { overpassQuery, wanted } from './areas.js';
import { FIXES } from './fixes.js';

export async function loadArea(id) {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${id}.json`);
  if (!res.ok) throw new Error(`Cannot load data/${id}.json (${res.status})`);
  return res.json();
}

const cache = new Map();
export async function fetchOverpass(box) {
  const query = overpassQuery(box);
  if (cache.has(query)) return cache.get(query);
  try {
    const kept = sessionStorage.getItem('overpass:' + query);
    if (kept) { const data = JSON.parse(kept); cache.set(query, data); return data; }
  } catch { /* no storage: fetch */ }
  const res = await fetch(CONFIG.overpass, { method: 'POST', body: new URLSearchParams({ data: query }) });
  if (!res.ok) throw new Error(`Overpass answered ${res.status}`);
  const data = await res.json();
  cache.set(query, data);
  try { sessionStorage.setItem('overpass:' + query, JSON.stringify(data)); } catch { /* too big or no storage */ }
  return data;
}

export async function readDroppedFile(file) {
  const text = await file.text();
  const name = file.name.toLowerCase();
  if (name.endsWith('.osm') || text.trimStart().startsWith('<')) return fromOsmXml(text);
  const json = JSON.parse(text);
  if (json.type === 'FeatureCollection' || json.type === 'Feature') return fromGeoJson(json);
  return json;                                       // Overpass JSON
}

// ---- other formats, turned into Overpass-style elements ----
function fromOsmXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const tagsOf = (el) => { const t = {}; for (const k of el.querySelectorAll(':scope > tag')) t[k.getAttribute('k')] = k.getAttribute('v'); return t; };
  const nodes = new Map(), ways = new Map(), elements = [];
  for (const n of doc.querySelectorAll('node')) {
    const p = { lat: +n.getAttribute('lat'), lon: +n.getAttribute('lon') };
    nodes.set(n.getAttribute('id'), p);
    const tags = tagsOf(n);
    if (Object.keys(tags).length) elements.push({ type: 'node', id: +n.getAttribute('id'), ...p, tags });
  }
  for (const w of doc.querySelectorAll('way')) {
    const refs = [...w.querySelectorAll(':scope > nd')].map((nd) => nd.getAttribute('ref'));
    const way = { type: 'way', id: +w.getAttribute('id'), nodes: refs.map(Number), geometry: refs.map((r) => nodes.get(r)).filter(Boolean), tags: tagsOf(w) };
    ways.set(w.getAttribute('id'), way);
    elements.push(way);
  }
  for (const r of doc.querySelectorAll('relation')) {
    const members = [...r.querySelectorAll(':scope > member')].filter((m) => m.getAttribute('type') === 'way').map((m) => ({
      type: 'way', ref: +m.getAttribute('ref'), role: m.getAttribute('role'), geometry: ways.get(m.getAttribute('ref'))?.geometry
    })).filter((m) => m.geometry);
    elements.push({ type: 'relation', id: +r.getAttribute('id'), members, tags: tagsOf(r) });
  }
  return { elements };
}

function fromGeoJson(json) {
  const features = json.type === 'Feature' ? [json] : json.features;
  const elements = [];
  let next = -1;
  const pt = ([lon, lat]) => ({ lat, lon });
  for (const f of features) {
    const tags = { ...(f.properties?.tags ?? f.properties ?? {}) };
    const id = Number(String(f.id ?? f.properties?.['@id'] ?? '').replace(/\D/g, '')) || next--;
    const g = f.geometry;
    if (!g) continue;
    if (g.type === 'Point') elements.push({ type: 'node', id, ...pt(g.coordinates), tags });
    else if (g.type === 'LineString') elements.push({ type: 'way', id, geometry: g.coordinates.map(pt), tags });
    else if (g.type === 'Polygon') elements.push({ type: 'way', id, geometry: g.coordinates[0].map(pt), tags });
    else if (g.type === 'MultiPolygon' || g.type === 'MultiLineString') {
      const rings = g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : g.coordinates;
      elements.push({ type: 'relation', id, tags, members: rings.map((r, i) => ({ type: 'way', ref: id * 1000 - i, role: 'outer', geometry: r.map(pt) })) });
    }
  }
  return { elements };
}

// ---- sorting into features ----

// Join the outer member ways of a multipolygon into closed rings.
function rings(members) {
  const parts = members.filter((m) => m.role !== 'inner' && m.geometry?.length > 1).map((m) => m.geometry.filter(Boolean).slice());
  const same = (a, b) => Math.abs(a.lat - b.lat) < 1e-9 && Math.abs(a.lon - b.lon) < 1e-9;
  const out = [];
  while (parts.length) {
    let ring = parts.shift();
    let grown = true;
    while (!same(ring[0], ring[ring.length - 1]) && grown) {
      grown = false;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], end = ring[ring.length - 1];
        if (same(p[0], end)) ring = ring.concat(p.slice(1));
        else if (same(p[p.length - 1], end)) ring = ring.concat(p.slice(0, -1).reverse());
        else if (same(p[p.length - 1], ring[0])) ring = p.concat(ring.slice(1));
        else if (same(p[0], ring[0])) ring = p.slice().reverse().concat(ring.slice(1));
        else continue;
        parts.splice(i, 1); grown = true; break;
      }
    }
    if (ring.length >= 4) out.push(ring);
  }
  return out;
}

const CAR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'road']);
export const roadKind = (h) => (h ?? '').replace(/_link$/, '');
export const isCarRoad = (h) => CAR.has(roadKind(h));

export function toFeatures(data) {
  const f = { buildings: [], roads: [], water: [], waterways: [], green: [], parking: [], residential: [], trees: [], theatres: [], piers: [] };
  for (const e of data.elements ?? []) {
    const t = e.tags ?? {};
    if (!wanted(t) || FIXES.remove.has(e.id)) continue;
    // an open-air theatre is mapped as a building, but it is tiers of seats round a stage
    if (t['theatre:type'] === 'amphi' && e.type === 'way') { f.theatres.push({ id: e.id, ring: e.geometry.filter(Boolean), tags: t }); continue; }
    if (e.type === 'node') {
      if (t.natural === 'tree') f.trees.push({ id: e.id, lat: e.lat, lon: e.lon });
      continue;
    }
    const shapes = e.type === 'way' ? [e.geometry.filter(Boolean)] : rings(e.members ?? []);
    const closed = (g) => g.length >= 4 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
    // piers and landing stages: concrete platforms over the water (or floating ones)
    if (t.man_made === 'pier') {
      for (const g of shapes) if (g.length > 1) f.piers.push({ id: e.id, line: g, area: closed(g), width: parseFloat(t.width) || 3, floating: t.floating === 'yes' });
      continue;
    }
    if (t.building && t.building !== 'no' && !t['building:part']) {
      for (const g of shapes) if (closed(g) || e.type === 'relation') f.buildings.push({ id: e.id, ring: g, tags: t });
    } else if (t.highway && e.type === 'way') {
      if (t.area === 'yes') continue;
      f.roads.push({ id: e.id, kind: roadKind(t.highway), car: isCarRoad(t.highway), nodes: e.nodes ?? [], line: shapes[0], tags: t,
        aisle: t.service === 'parking_aisle' });
    } else if (t.natural === 'water' || t.natural === 'coastline') {
      for (const g of shapes) if (g.length > 2) f.water.push({ id: e.id, ring: g });
    } else if (t.waterway && e.type === 'way') {
      f.waterways.push({ id: e.id, line: shapes[0], kind: t.waterway });
    } else if (t.leisure === 'park' || t.leisure === 'garden' || ['grass', 'forest', 'meadow', 'farmland', 'orchard', 'vineyard'].includes(t.landuse) || ['wood', 'scrub', 'heath', 'grassland'].includes(t.natural)) {
      const kind = t.landuse === 'forest' || t.natural === 'wood' ? 'forest'
        : t.natural === 'scrub' || t.natural === 'heath' ? 'scrub'
        : ['farmland', 'orchard', 'vineyard'].includes(t.landuse) ? 'farm'
        : t.leisure === 'park' || t.leisure === 'garden' ? t.leisure : 'grass';
      for (const g of shapes) if (g.length > 3) f.green.push({ id: e.id, ring: g, kind });
    } else if (t.leisure === 'pitch') {
      for (const g of shapes) if (g.length > 3) f.green.push({ id: e.id, ring: g, kind: 'pitch' });
    } else if (t.amenity === 'parking') {
      for (const g of shapes) if (g.length > 3) f.parking.push({ id: e.id, ring: g });
    } else if (t.landuse === 'residential') {
      for (const g of shapes) if (g.length > 3) f.residential.push({ id: e.id, ring: g });
    }
  }
  return f;
}
