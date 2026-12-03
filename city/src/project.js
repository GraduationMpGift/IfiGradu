// From latitude/longitude to local metres, and cut to the area's box.
// x runs east, z runs south (so north is -z), y is up. The origin is the middle of the box.
import { CONFIG } from './config.js';
import { hash01 } from './random.js';
import { FIXES } from './fixes.js';

const R = 6378137, K = (Math.PI / 180) * R;

export function projection(box) {
  const lat0 = (box.north + box.south) / 2, lon0 = (box.east + box.west) / 2, c = Math.cos((lat0 * Math.PI) / 180);
  const toXZ = (p) => [(p.lon - lon0) * c * K, (lat0 - p.lat) * K];
  const toLL = (x, z) => ({ lat: lat0 - z / K, lon: lon0 + x / (c * K) });
  const [x0, z0] = toXZ({ lat: box.north, lon: box.west }), [x1, z1] = toXZ({ lat: box.south, lon: box.east });
  return { toXZ, toLL, bounds: { x0, z0, x1, z1, w: x1 - x0, d: z1 - z0 } };
}

// ---- small geometry helpers ----
export function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; a += x1 * z2 - x2 * z1; }
  return a / 2;
}
// An open-air theatre as a circle round the middle of its mapped outline (mean radius), and that
// circle as an outline of n points.
export function theatreCircle(t, n = 32) {
  const cx = t.pts.reduce((s, p) => s + p[0], 0) / t.pts.length, cz = t.pts.reduce((s, p) => s + p[1], 0) / t.pts.length;
  const R = t.pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cz), 0) / t.pts.length;
  const ring = Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * R, cz + Math.sin((i / n) * Math.PI * 2) * R]);
  return { cx, cz, R, ring };
}

export function pointInPolygon(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function distToSegment(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
// Corners going round with positive signed area (then the outside of edge a->b is at (dz, -dx)),
// without the repeated last corner and without corners closer than 5 cm.
export function cleanRing(pts) {
  let p = pts.slice();
  if (p.length > 1 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1e-6) p.pop();
  p = p.filter((q, i) => { const n = p[(i + 1) % p.length]; return Math.hypot(q[0] - n[0], q[1] - n[1]) > 0.05; });
  if (signedArea(p) < 0) p.reverse();
  return p;
}

// Polygon cut to a rectangle (Sutherland-Hodgman).
function clipPolygon(pts, { x0, z0, x1, z1 }) {
  let out = pts;
  const edges = [
    [(p) => p[0] >= x0, (a, b) => { const t = (x0 - a[0]) / (b[0] - a[0]); return [x0, a[1] + (b[1] - a[1]) * t]; }],
    [(p) => p[0] <= x1, (a, b) => { const t = (x1 - a[0]) / (b[0] - a[0]); return [x1, a[1] + (b[1] - a[1]) * t]; }],
    [(p) => p[1] >= z0, (a, b) => { const t = (z0 - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, z0]; }],
    [(p) => p[1] <= z1, (a, b) => { const t = (z1 - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, z1]; }]
  ];
  for (const [inside, cut] of edges) {
    const input = out; out = [];
    if (!input.length) break;
    for (let i = 0; i < input.length; i++) {
      const cur = input[i], prev = input[(i + input.length - 1) % input.length];
      if (inside(cur)) { if (!inside(prev)) out.push(cut(prev, cur)); out.push(cur); }
      else if (inside(prev)) out.push(cut(prev, cur));
    }
  }
  return out;
}

// Polyline cut to a rectangle: the pieces inside.
function clipLine(path, { x0, z0, x1, z1 }) {
  const pieces = []; let cur = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], dx = bx - ax, dz = bz - az;
    let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]]) {
      if (p === 0) { if (q < 0) ok = false; continue; }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (!ok || t0 > t1) { if (cur.length > 1) pieces.push(cur); cur = []; continue; }
    if (!cur.length) cur.push([ax + dx * t0, az + dz * t0]);
    cur.push([ax + dx * t1, az + dz * t1]);
    if (t1 < 1) { pieces.push(cur); cur = []; }
  }
  if (cur.length > 1) pieces.push(cur);
  return pieces;
}

function buildingHeight(b) {
  const t = b.tags;
  const fixed = FIXES.floors.get(b.id);
  if (fixed) return { h: fixed * CONFIG.storey, levels: fixed };
  const h = parseFloat(String(t.height ?? '').replace(',', '.'));
  if (h > 0) return { h, levels: Math.max(1, Math.round(h / CONFIG.storey)) };
  const levels = parseFloat(t['building:levels']);
  if (levels > 0) return { h: levels * CONFIG.storey, levels: Math.round(levels) };
  // nothing known: a kiosk or shed stays one storey, anything else gets a seeded height
  if (Math.abs(signedArea(b.pts)) < CONFIG.smallBuilding) return { h: CONFIG.storey, levels: 1 };
  const [lo, hi] = CONFIG.randomHeight;
  const rh = lo + hash01(b.id, 7) * (hi - lo);
  return { h: rh, levels: Math.max(1, Math.round(rh / CONFIG.storey)) };
}

export function projectFeatures(f, box) {
  const { toXZ, bounds } = projection(box);
  const B = bounds;
  // the world round the map: land cover and water reach this far past the edge, seen faded
  const M = CONFIG.surroundings;
  const outer = { x0: B.x0 - M, z0: B.z0 - M, x1: B.x1 + M, z1: B.z1 + M, w: B.w + 2 * M, d: B.d + 2 * M };
  const inBox = (x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
  const poly = (ring) => cleanRing(ring.map(toXZ));
  const world = { bounds, outer, buildings: [], roads: [], junctions: [], water: [], waterways: [], green: [], parking: [], residential: [], trees: [], theatres: [], piers: [] };

  // buildings: whole, kept when their middle is inside the box
  for (const b of f.buildings) {
    const pts = poly(b.ring);
    if (pts.length < 3) continue;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    if (!inBox(cx, cz)) continue;
    world.buildings.push({ id: b.id, pts, ...buildingHeight({ ...b, pts }), tags: b.tags });
  }
  for (const t of f.theatres) {
    const pts = poly(t.ring);
    if (pts.length >= 3) world.theatres.push({ id: t.id, pts, tags: t.tags });
  }

  // junctions: nodes where three or more car-road arms meet (found before cutting, from shared node ids)
  const W = CONFIG.roads.width;
  const arms = new Map();
  for (const r of f.roads) {
    if (!r.car || !r.nodes.length || r.nodes.length !== r.line.length) continue;
    const pts = r.line.map(toXZ), n = pts.length;
    const closed = r.nodes[0] === r.nodes[n - 1];
    for (let i = 0; i < n; i++) {
      if (closed && i === n - 1) continue;
      const id = r.nodes[i];
      if (!arms.has(id)) arms.set(id, { x: pts[i][0], z: pts[i][1], arms: [] });
      const add = (j) => {
        const dx = pts[j][0] - pts[i][0], dz = pts[j][1] - pts[i][1], len = Math.hypot(dx, dz);
        if (len > 0.01) arms.get(id).arms.push({ dx: dx / len, dz: dz / len, width: W[r.kind] ?? 6, kind: r.kind, way: r.id });
      };
      if (i > 0 || closed) add(i > 0 ? i - 1 : n - 2);
      if (i < n - 1) add(i + 1);
    }
  }
  for (const j of arms.values()) if (j.arms.length >= 3 && inBox(j.x, j.z)) world.junctions.push(j);

  // roads: cut to the box
  for (const r of f.roads) {
    const pts = r.line.map(toXZ);
    for (const piece of clipLine(pts, B)) {
      world.roads.push({ id: r.id, kind: r.kind, car: r.car, width: W[r.kind] ?? (r.car ? 6 : 2), pts: piece, tags: r.tags,
        sidewalk: r.car && r.kind !== 'service' && r.tags.sidewalk !== 'no', aisle: !!r.aisle });
    }
  }

  // land cover reaches past the edge (the outer frame); parking stays inside the map
  const areas = (list, key, frame = outer) => {
    for (const a of list) {
      const pts = clipPolygon(poly(a.ring), frame);
      if (pts.length >= 3 && Math.abs(signedArea(pts)) > 1) world[key].push(key === 'green' ? { kind: a.kind, id: a.id, pts } : pts);
    }
  };
  // Water is kept whole: the lake is one long outline wrapped round the peninsula, and cutting it
  // makes a ring that touches itself. The water plane only covers the outer frame anyway.
  for (const w of f.water) {
    const pts = poly(w.ring);
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    if (pts.length >= 3 && Math.max(...xs) > outer.x0 && Math.min(...xs) < outer.x1 && Math.max(...zs) > outer.z0 && Math.min(...zs) < outer.z1) world.water.push(pts);
  }
  areas(f.green, 'green');
  areas(f.parking.map((p) => ({ ring: p.ring })), 'parking', B);
  areas(f.residential.map((p) => ({ ring: p.ring })), 'residential');
  for (const w of f.waterways) for (const piece of clipLine(w.line.map(toXZ), outer)) world.waterways.push({ pts: piece, kind: w.kind });
  for (const t of f.trees) { const [x, z] = toXZ(t); if (inBox(x, z)) world.trees.push([x, z]); }
  for (const p of f.piers ?? []) {
    const pts = p.area ? poly(p.line) : p.line.map(toXZ);
    if (pts.length >= 2 && pts.some(([x, z]) => inBox(x, z))) world.piers.push({ id: p.id, pts, area: p.area, width: p.width, floating: p.floating });
  }
  // The lake outline is sometimes traced round a pier, so the pier comes out as a thin spit of land.
  // The outline goes straight across the pier's base instead: the pier stands over the water.
  for (const p of world.piers) {
    if (p.floating || !p.area) continue;
    const near = ([x, z]) => pointInPolygon(x, z, p.pts) || p.pts.some((a, i) => distToSegment(x, z, ...a, ...p.pts[(i + 1) % p.pts.length]) < CONFIG.shore.pierSpit);
    world.water = world.water.map((ring) => {
      const keep = ring.filter((q) => !near(q));
      return keep.length >= 3 && keep.length > ring.length / 2 ? keep : ring;
    });
  }
  fitStreets(world);
  return world;
}

// Streets are drawn no wider than the room between their buildings. Each street is cut into
// sections of about 40 m; along a section the distance to the nearer wall is measured every few
// metres (the street is centred on its line, so twice that is its room), and the second-narrowest
// measurement is the room the section has. A section that does not fit loses sidewalk
// first, then its sidewalks, then road width, down to a minimum for its kind. Crosswalks at
// junctions follow the fitted widths.
function fitStreets(world) {
  const R = CONFIG.roads, CELL = 25, grid = new Map();
  for (const b of world.buildings) {
    const xs = b.pts.map((p) => p[0]), zs = b.pts.map((p) => p[1]);
    for (let cx = Math.floor(Math.min(...xs) / CELL); cx <= Math.floor(Math.max(...xs) / CELL); cx++)
      for (let cz = Math.floor(Math.min(...zs) / CELL); cz <= Math.floor(Math.max(...zs) / CELL); cz++) {
        const k = cx + ',' + cz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b.pts);
      }
  }
  const inB = (x, z) => (grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? []).some((pts) => pointInPolygon(x, z, pts));
  const fitted = new Map(), out = [];
  // cut a polyline into pieces of about len metres (sharing their end points)
  const cut = (pts, len) => {
    const pieces = []; let cur = [pts[0]], run = 0;
    for (let i = 1; i < pts.length; i++) {
      let [ax, az] = cur[cur.length - 1];
      const [bx, bz] = pts[i];
      let L = Math.hypot(bx - ax, bz - az);
      while (run + L > len && L > 1) {
        const t = (len - run) / L, p = [ax + (bx - ax) * t, az + (bz - az) * t];
        cur.push(p); pieces.push(cur); cur = [p];
        ax = p[0]; az = p[1]; L = Math.hypot(bx - ax, bz - az); run = 0;
      }
      cur.push(pts[i]); run += L;
    }
    if (cur.length > 1) { if (run < len / 3 && pieces.length) pieces[pieces.length - 1].push(...cur.slice(1)); else pieces.push(cur); }
    return pieces;
  };
  for (const whole of world.roads) {
    whole.walk = whole.sidewalk ? R.sidewalk : 0;
    if (!whole.car || whole.aisle || whole.tags.tunnel || whole.tags.covered) { out.push(whole); continue; }
    for (const pts of cut(whole.pts, R.fitSection)) {
      const r = { ...whole, pts };
      out.push(r);
      const want = r.width + 2 * r.walk, look = want / 2 + 1, gaps = [];
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.01) continue;
        const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
        for (let t = Math.min(2, L / 2); t < L; t += R.fitStep) {
          const x = ax + ux * t, z = az + uz * t;
          // the street is drawn centred on its line, so the nearer wall decides: twice that distance
          let near = look;
          for (const s of [1, -1]) { let d = 0.25; while (d < near && !inB(x + nx * d * s, z + nz * d * s)) d += 0.5; near = Math.min(near, d); }
          gaps.push(near * 2);
        }
      }
      if (!gaps.length) continue;
      gaps.sort((a, b) => a - b);
      const room = gaps[Math.min(1, gaps.length - 1)] - R.fitMargin;
      if (room >= want) continue;
      const min = R.minWidth[r.kind] ?? 3.5;
      let walk = Math.max(0, Math.min(r.walk, (room - min) / 2));
      if (walk < R.minSidewalk) walk = 0;
      r.walk = walk; r.sidewalk = walk > 0;
      r.width = Math.max(min, Math.min(r.width, room - 2 * walk));
      fitted.set(r.id, Math.min(fitted.get(r.id) ?? Infinity, r.width));
    }
  }
  world.roads = out;
  for (const j of world.junctions) for (const a of j.arms) if (fitted.has(a.way)) a.width = fitted.get(a.way);
}
