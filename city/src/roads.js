// Roads as flat ribbons in layers: sidewalks (tiled, both sides of car roads), footpaths, asphalt,
// curbs, and the paint on top (centre lines, double yellow lines, zebra crosswalks).
// Also returns where things stand along the streets: lamps, roadside trees, parked cars, and the
// sidewalk lines pedestrians walk on.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng } from './random.js';
import { tint } from './tints.js';

const Y = { sidewalk: 0.35, foot: 0.36, asphalt: 0.37, curb: 0.38, paint: 0.39 };   // metres above the ground
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary']);
const MINOR = new Set(['tertiary', 'unclassified', 'residential', 'living_street', 'road']);

// Triangles lying on the ground (y above it at each corner), facing up, collected for one layer.
function layer(H) {
  const P = [];
  const tri = (a, b, c, y) => {
    // keep every triangle facing up
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    for (const p of up >= 0 ? [a, b, c] : [a, c, b]) P.push(p[0], H(p[0], p[1]) + y, p[1]);
  };
  return {
    tri,
    quad(a, b, c, d, y) { tri(a, b, c, y); tri(a, c, d, y); },
    disc(x, z, r, y, n = 10) {
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        tri([x, z], [x + Math.cos(a0) * r, z + Math.sin(a0) * r], [x + Math.cos(a1) * r, z + Math.sin(a1) * r], y);
      }
    },
    mesh(material) {
      if (!P.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      const nrm = new Float32Array(P.length);
      for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      return new THREE.Mesh(g, material);
    }
  };
}

// A strip of width w along a polyline, with round joints (and round ends unless they sit on the
// area's edge, where the road is cut).
function ribbon(L, pts, w, y, onEdge) {
  const h = w / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
    if (len < 0.01) continue;
    const nx = (-(bz - az) / len) * h, nz = ((bx - ax) / len) * h;
    L.quad([ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz], y);
  }
  pts.forEach(([x, z], i) => {
    if (i === 0 || i === pts.length - 1) { if (!onEdge(x, z)) L.disc(x, z, h, y); return; }
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i + 1];
    const d1 = Math.atan2(z - az, x - ax), d2 = Math.atan2(bz - z, bx - x);
    if (Math.abs(Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1))) > 0.05) L.disc(x, z, h, y);   // a real bend
  });
}

// Tiled paving: grout lines every metre in world space, so tiles line up across every strip.
// colour and grout are surface keys (tints.js), so the paving changes with day and night
export function tileMaterial(color, grout) {
  const m = tint(new THREE.MeshLambertMaterial(), color);
  const uGrout = { value: new THREE.Color() };
  tint(m, grout, uGrout);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrout = uGrout;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;\nuniform vec3 uGrout;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 f = fract(vGround * 0.8); float line = step(f.x, 0.08) + step(f.y, 0.08);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGrout, clamp(line, 0.0, 1.0) * 0.6); }`);
  };
  return m;
}

// Extra points along a line, at most step metres apart, so a strip can follow the ground.
function densify(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

export function buildRoads(world, terrain) {
  const R = CONFIG.roads, B = world.bounds, H = terrain.heightAt;
  const onEdge = (x, z) => Math.abs(x - B.x0) < 0.05 || Math.abs(x - B.x1) < 0.05 || Math.abs(z - B.z0) < 0.05 || Math.abs(z - B.z1) < 0.05;
  const roads = world.roads.filter((r) => r.pts.length > 1).map((r) => ({ ...r, pts: densify(r.pts, R.follow) }));
  const car = roads.filter((r) => r.car);

  // ---- a grid of car-road segments, for "is this point on some other road?" ----
  const CELL = 20, grid = new Map();
  const key = (cx, cz) => cx + ',' + cz;
  car.forEach((r, ri) => {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const pad = r.width / 2 + r.walk + 4;
      for (let cx = Math.floor((Math.min(ax, bx) - pad) / CELL); cx <= Math.floor((Math.max(ax, bx) + pad) / CELL); cx++) {
        for (let cz = Math.floor((Math.min(az, bz) - pad) / CELL); cz <= Math.floor((Math.max(az, bz) + pad) / CELL); cz++) {
          const k = key(cx, cz);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push({ ri, way: r.id, ax, az, bx, bz, w: r.width });
        }
      }
    }
  });
  // On another car road (not this one, and not a continuation running the same way)?
  // extra widens the other road, dir is this road's direction.
  function onOtherRoad(x, z, self, extra = 0, dir = null) {
    for (const s of grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      if (s.ri === self || (self >= 0 && s.way === car[self].id)) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1;
      if (dir) { const dot = Math.abs((dx * dir[0] + dz * dir[1]) / Math.sqrt(l2)); if (dot > 0.92) continue; }
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
      if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < s.w / 2 + extra) return true;
    }
    return false;
  }
  const onAnyRoad = (x, z, extra = 0) => onOtherRoad(x, z, -1, extra);

  // walk along an offset line in steps of `step` metres: f(x, z, ux, uz, along) for each step
  function walk(pts, offset, step, f, start = 0) {
    let carry = start;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.01) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
      for (let t = carry; t < len; t += step) f(ax + ux * t + nx * offset, az + uz * t + nz * offset, ux, uz, t);
      carry = (carry - len) % step; if (carry < 0) carry += step;
    }
  }

  // ---- layers ----
  const sidewalk = layer(H), foot = layer(H), asphalt = layer(H), curb = layer(H), paint = layer(H), yellow = layer(H), lane = layer(H);
  for (const r of roads) {
    if (r.aisle) {
      // a parking aisle is a lane of the car park, not a street: car-park surface, no lines
      ribbon(lane, r.pts, CONFIG.parking.aisle, Y.foot, onEdge);
    } else if (r.car) {
      ribbon(asphalt, r.pts, r.width, Y.asphalt, onEdge);
      if (r.sidewalk) ribbon(sidewalk, r.pts, r.width + r.walk * 2, Y.sidewalk, onEdge);
    } else {
      ribbon(foot, r.pts, r.width, Y.foot, onEdge);
    }
  }

  // curbs: a light edge where asphalt meets sidewalk, broken where another road crosses
  car.forEach((r, ri) => {
    if (!r.sidewalk) return;
    for (const side of [-1, 1]) {
      let run = null;
      const flush = () => { if (run && run.length > 1) for (let i = 0; i < run.length - 1; i++) {
        const [ax, az] = run[i], [bx, bz] = run[i + 1], len = Math.hypot(bx - ax, bz - az) || 1;
        const nx = (-(bz - az) / len) * R.curb / 2, nz = ((bx - ax) / len) * R.curb / 2;
        curb.quad([ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz], Y.curb);
      } run = null; };
      walk(r.pts, side * (r.width / 2 + R.curb / 2), 2, (x, z) => {
        if (onOtherRoad(x, z, ri, 0.3)) { flush(); return; }
        (run ??= []).push([x, z]);
      });
      flush();
    }
  });

  // centre lines: dashed white on minor roads, double yellow on major ones; not across junctions
  car.forEach((r, ri) => {
    const major = MAJOR.has(r.kind);
    if (!major && !MINOR.has(r.kind)) return;
    const [on, off] = R.dash;
    const offsets = major ? [-0.2, 0.2] : [0];
    const step = major ? 2 : on + off, len = major ? 2 : on;
    for (const o of offsets) {
      walk(r.pts, o, step, (x, z, ux, uz) => {
        if (onOtherRoad(x + (ux * len) / 2, z + (uz * len) / 2, ri, R.junctionClear, [ux, uz])) return;
        const L = major ? yellow : paint, hw = major ? 0.06 : 0.075;
        const nx = -uz * hw, nz = ux * hw;
        L.quad([x + nx, z + nz], [x + ux * len + nx, z + uz * len + nz], [x + ux * len - nx, z + uz * len - nz], [x - nx, z - nz], Y.paint);
      });
    }
  });

  // zebra crosswalks, sparingly, as in the town: only at crossroads of a busier road (tertiary or
  // more) among buildings, one per crossroads, across its busiest arm, and never two close together
  // (OpenStreetMap draws one crossroads as several nodes a few metres apart). A crosswalk that would
  // lie on another road is left out.
  const near = new Set();                          // 20 m cells with a building in them
  for (const b of world.buildings) for (const [x, z] of b.pts) near.add(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  const inTown = (x, z) => {
    const n = Math.ceil(R.crosswalkTown / CELL);
    for (let cx = Math.floor(x / CELL) - n; cx <= Math.floor(x / CELL) + n; cx++)
      for (let cz = Math.floor(z / CELL) - n; cz <= Math.floor(z / CELL) + n; cz++) if (near.has(key(cx, cz))) return true;
    return false;
  };
  const onRoadBut = (x, z, way) => (grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []).some((s) => {
    if (s.way === way) return false;
    const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
    return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < s.w / 2;
  });
  const BUSY = ['trunk', 'primary', 'secondary', 'tertiary'], zebras = [];
  const rank = (kind) => (BUSY.includes(kind) ? BUSY.length - BUSY.indexOf(kind) : 0);
  const busy = (j) => Math.max(...j.arms.map((a) => rank(a.kind)));
  for (const j of [...world.junctions].sort((p, q) => busy(q) - busy(p))) {
    if (!busy(j) || !inTown(j.x, j.z) || zebras.some((p) => Math.hypot(p[0] - j.x, p[1] - j.z) < R.crosswalkSpacing)) continue;
    const widest = Math.max(...j.arms.map((a) => a.width));
    const arms = j.arms.filter((a) => BUSY.includes(a.kind)).sort((p, q) => q.width - p.width || BUSY.indexOf(p.kind) - BUSY.indexOf(q.kind));
    for (const a of arms) {
      const others = j.arms.filter((o) => o !== a && Math.abs(o.dx * a.dx + o.dz * a.dz) < 0.9);
      const clear = (others.length ? Math.max(...others.map((o) => o.width)) : widest) / 2 + R.crosswalkGap + R.crosswalkDepth / 2;
      const cx = j.x + a.dx * clear, cz = j.z + a.dz * clear;
      if (Math.abs(cx - B.x0) < 2 || Math.abs(cx - B.x1) < 2 || Math.abs(cz - B.z0) < 2 || Math.abs(cz - B.z1) < 2) continue;
      const nx = -a.dz, nz = a.dx, d = R.crosswalkDepth / 2, ends = [-a.width / 2, a.width / 2];
      if (ends.some((s) => [-d, d].some((e) => onRoadBut(cx + nx * s + a.dx * e, cz + nz * s + a.dz * e, a.way)))) continue;
      for (let s = -a.width / 2 + 0.6; s <= a.width / 2 - 0.4; s += 1.0) {
        const x = cx + nx * s, z = cz + nz * s, hw = 0.25;
        paint.quad([x - a.dx * d + nx * hw, z - a.dz * d + nz * hw], [x + a.dx * d + nx * hw, z + a.dz * d + nz * hw],
                   [x + a.dx * d - nx * hw, z + a.dz * d - nz * hw], [x - a.dx * d - nx * hw, z - a.dz * d - nz * hw], Y.paint);
      }
      zebras.push([j.x, j.z]);
      break;
    }
  }

  // The layers are drawn in a fixed order (sidewalks, car-park edges, footpaths, asphalt, aisles,
  // curbs, paint), each over the ones before, and none writes depth: a strip only follows the ground
  // at its own points, so on the hills two layers a centimetre apart cross each other and the lower
  // one would show through the upper in patches. They still hide behind buildings, cars and trees.
  const group = new THREE.Group(), detail = new THREE.Group();   // detail: curbs and paint, hidden when zoomed far out
  group.add(detail);
  const ORDER = ['sidewalk', 'lotWalk', 'foot', 'asphalt', 'lane', 'curb', 'paint', 'yellow'];
  const add = (L, name, mat, into = group) => {
    mat.depthWrite = false;
    const m = L.mesh(mat);
    if (m) { m.renderOrder = 1 + ORDER.indexOf(name); into.add(m); }
  };
  add(sidewalk, 'sidewalk', tileMaterial('sidewalk', 'sidewalkGrout'));
  add(foot, 'foot', tileMaterial('foot', 'footGrout'));
  add(asphalt, 'asphalt', tint(new THREE.MeshLambertMaterial(), 'asphalt'));
  add(lane, 'lane', tint(new THREE.MeshLambertMaterial(), 'aisle'));
  add(curb, 'curb', tint(new THREE.MeshLambertMaterial(), 'curb'), detail);
  add(paint, 'paint', new THREE.MeshLambertMaterial({ color: '#e8ecf5' }), detail);
  add(yellow, 'yellow', new THREE.MeshLambertMaterial({ color: '#e0b040' }), detail);

  // ---- where things stand along the streets ----
  const P = CONFIG.props;
  const lamps = [], roadTrees = [], parked = [], walks = [];

  // car parks: a paved sidewalk round the edge, with lamps along it facing in
  const lotWalk = layer(H);
  for (const lot of world.parking) {
    const ring = densify(lot.concat([lot[0]]), R.follow);
    ribbon(lotWalk, ring, R.sidewalk, Y.sidewalk + 0.005, () => false);
    const cx = lot.reduce((s2, q) => s2 + q[0], 0) / lot.length, cz = lot.reduce((s2, q) => s2 + q[1], 0) / lot.length;
    walk(ring, 0, CONFIG.props.lampEvery, (x, z) => {
      const dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz) || 1;
      lamps.push({ x, z, face: [dx / d, dz / d] });
    }, 4);
  }
  add(lotWalk, 'lotWalk', tileMaterial('sidewalk', 'sidewalkGrout'));
  // aisles, for the cars and the tree rows between the bays (props.js)
  const aisles = roads.filter((r) => r.aisle).map((r) => r.pts);
  car.forEach((r, ri) => {
    const r1 = rng(Math.abs(r.id % 2147483647) + 17);
    if (r.sidewalk) {
      const edge = r.width / 2 + r.walk - 0.5;
      let side = 1;
      walk(r.pts, 0, P.lampEvery, (x, z, ux, uz) => {
        side = -side;
        const px = x - uz * edge * side, pz = z + ux * edge * side;
        if (!onOtherRoad(px, pz, ri, R.lampClear)) lamps.push({ x: px, z: pz, face: [uz * side, -ux * side] });
      }, P.lampEvery * r1());
      if (MAJOR.has(r.kind)) {
        for (const s of [-1, 1]) walk(r.pts, s * (r.width / 2 + r.walk - 0.9), P.roadTreeEvery, (x, z) => {
          if (!onOtherRoad(x, z, ri, 1)) roadTrees.push({ x, z });
        }, P.roadTreeEvery / 2 + 3);
      }
      // the middle of each sidewalk, for pedestrians
      for (const s of [-1, 1]) {
        const line = [];
        walk(r.pts, s * (r.width / 2 + r.walk / 2), 2, (x, z) => line.push([x, z]));
        if (line.length > 3) walks.push(line);
      }
    }
    if (MINOR.has(r.kind) || r.kind === 'secondary') {
      for (const s of [-1, 1]) walk(r.pts, s * (r.width / 2 - 1.1), 6, (x, z, ux, uz) => {
        if (r1() < P.streetCars && !onOtherRoad(x, z, ri, 8)) parked.push({ x, z, rot: Math.atan2(ux, uz) });
      }, 3);
    }
  });

  return { group, detail, lamps, roadTrees, parked, walks, aisles, onAnyRoad, crosswalks: zebras.length };
}
