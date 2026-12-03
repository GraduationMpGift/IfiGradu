// Everything that repeats, drawn with InstancedMesh: trees and bushes, streetlamps (with a glow and
// a pool of light on the ground), rooftop units, parked cars, and pedestrians on the sidewalks.
// Each kind is split into square tiles, so tiles off screen are skipped when zoomed in; small things
// are hidden when zoomed far out.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, pick } from './random.js';
import { tint } from './tints.js';
import { pointInPolygon, distToSegment, signedArea, theatreCircle } from './project.js';

const tmp = new THREE.Object3D(), col = new THREE.Color();

// One InstancedMesh per tile of the map; returns a group of them (or null when there is nothing).
export function instanced(geo, mat, items, place, color) {
  if (!items.length) return null;
  const T = CONFIG.props.tile, tiles = new Map();
  items.forEach((it, i) => {
    const k = Math.floor(it.x / T) + ',' + Math.floor(it.z / T);
    if (!tiles.has(k)) tiles.set(k, []);
    tiles.get(k).push(i);
  });
  const g = new THREE.Group();
  for (const idx of tiles.values()) {
    const m = new THREE.InstancedMesh(geo, mat, idx.length);
    idx.forEach((i, j) => {
      tmp.position.set(0, 0, 0); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1);
      place(items[i], tmp); tmp.updateMatrix(); m.setMatrixAt(j, tmp.matrix);
      if (color) m.setColorAt(j, col.set(color(items[i], i)));
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();                       // lets the tile be skipped when it is off screen
    g.add(m);
  }
  return g;
}

// A soft round spot, white in the middle, for lamp glows and light pools.
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildProps(world, roads, roofSpots, mood, terrain, shore = { trees: [], lamps: [], walks: [], isWet: null }) {
  const G = terrain.heightAt;
  const P = CONFIG.props, group = new THREE.Group(), r = rng(1234);

  // ---- what is already taken: buildings and all roads ----
  const CELL = 20, bgrid = new Map(), sgrid = new Map();
  const cells = (x0, z0, x1, z1, f) => { for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) f(cx + ',' + cz); };
  const theatres = (world.theatres ?? []).map((t) => theatreCircle(t));   // round, as buildings.js draws them
  for (const b of [...world.buildings, ...theatres.map((t) => ({ pts: t.ring }))]) {
    const xs = b.pts.map((p) => p[0]), zs = b.pts.map((p) => p[1]);
    cells(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (k) => { if (!bgrid.has(k)) bgrid.set(k, []); bgrid.get(k).push(b.pts); });
  }
  for (const rd of world.roads) for (let i = 0; i < rd.pts.length - 1; i++) {
    const [ax, az] = rd.pts[i], [bx, bz] = rd.pts[i + 1], pad = rd.width / 2 + 3;
    const seg = { ax, az, bx, bz, w: rd.width + (rd.sidewalk ? rd.walk * 2 : 0) };
    cells(Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad, (k) => { if (!sgrid.has(k)) sgrid.set(k, []); sgrid.get(k).push(seg); });
  }
  const at = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  const inBuilding = (x, z) => (bgrid.get(at(x, z)) ?? []).some((pts) => pointInPolygon(x, z, pts));
  const onPaving = (x, z, pad = 0.5) => (sgrid.get(at(x, z)) ?? []).some((s) => distToSegment(x, z, s.ax, s.az, s.bx, s.bz) < s.w / 2 + pad);
  const blocked = world.blocked ?? [];             // terraces of the places (places.js)
  // no tree, lamp or car on the lake: the point and a little round it must be dry
  const wet = shore.isWet ?? (() => false), M = P.shoreMargin;
  const dry = (x, z) => !wet(x, z) && !wet(x + M, z) && !wet(x - M, z) && !wet(x, z + M) && !wet(x, z - M);
  const free = (x, z) => dry(x, z) && !inBuilding(x, z) && !onPaving(x, z) && !blocked.some((pts) => pointInPolygon(x, z, pts));
  // is any building within about d metres? (lamps only light streets where people live)
  const nearBuilding = (x, z, d) => {
    for (let cx = Math.floor((x - d) / CELL); cx <= Math.floor((x + d) / CELL); cx++)
      for (let cz = Math.floor((z - d) / CELL); cz <= Math.floor((z + d) / CELL); cz++) if (bgrid.has(cx + ',' + cz)) return true;
    return false;
  };

  // ---- car parks with mapped aisles: cars nose-in on both sides, a row of trees behind each row of
  // cars (between back-to-back bays), like the lakeside car park on Λεωφ. Κύκνων ----
  const K = CONFIG.parking, inLot = (x, z) => world.parking.find((lot) => pointInPolygon(x, z, lot));
  const aisleCars = [], lotTrees = [], lotsWithAisles = new Set();
  const along = (pts, offset, step, f) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.01) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      for (let t = step / 2; t < len; t += step) f(ax + ux * t - uz * offset, az + uz * t + ux * offset, ux, uz);
    }
  };
  for (const pts of roads.aisles) {
    for (const side of [-1, 1]) {
      along(pts, side * (K.aisle / 2 + K.carDepth / 2), K.bay, (x, z, ux, uz) => {
        const lot = inLot(x, z);
        if (!lot || inBuilding(x, z)) return;
        lotsWithAisles.add(lot);
        if (r() < P.aisleFill) aisleCars.push({ x, z, rot: Math.atan2(-uz * side, ux * side) });
      });
      along(pts, side * (K.aisle / 2 + K.carDepth + 0.7), P.lotTreeEvery, (x, z) => {
        if (inLot(x, z) && !inBuilding(x, z) && dry(x, z)) lotTrees.push({ x, z, s: 0.85 + r() * 0.3 });
      });
    }
  }

  // ---- trees: parks, woods, along primary roads, single mapped trees; bushes on scrub ----
  const trees = [], woods = [], bushes = [];   // town trees; trees of the woods and scrub (only drawn up close)
  const per = { park: P.parkTreeArea, garden: P.parkTreeArea, grass: P.parkTreeArea * 3, forest: P.woodTreeArea, scrub: P.scrubBushArea };
  // parks first, so the town's trees are never squeezed out by the size of the woods
  const order = ['park', 'garden', 'grass', 'forest', 'scrub'];
  const B = world.bounds, inMap = (x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
  for (const g of world.green.filter((g) => per[g.kind]).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
    const list = g.kind === 'scrub' ? bushes : g.kind === 'forest' ? woods : trees;
    const area = Math.abs(signedArea(g.pts));
    const want = Math.floor(area / per[g.kind]);
    const xs = g.pts.map((p) => p[0]), zs = g.pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    for (let k = 0, tries = 0; k < want && tries < want * 4 && list.length < P.maxTrees; tries++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (!inMap(x, z) || !pointInPolygon(x, z, g.pts) || !free(x, z)) continue;
      list.push({ x, z, s: (g.kind === 'forest' ? 1 : 0.8) + r() * 0.55 }); k++;
    }
  }
  trees.push(...lotTrees);
  for (const t of roads.roadTrees) if (!inBuilding(t.x, t.z) && dry(t.x, t.z) && trees.length < P.maxTrees) trees.push({ x: t.x, z: t.z, s: 0.75 + r() * 0.3 });
  for (const [x, z] of world.trees) if (dry(x, z)) trees.push({ x, z, s: 1.1 });
  for (const t of shore.trees) if (free(t.x, t.z) && trees.length < P.maxTrees) trees.push(t);   // the lakeside
  const greens = ['#3a6a40', '#4f7f46', '#5e8c4a', '#2f5a35', '#46743f'];
  const leaf = tint(new THREE.MeshLambertMaterial(), 'leaf'), crownGeo = new THREE.IcosahedronGeometry(1.7, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.22, 1.8, 4, 1, true), bark = new THREE.MeshLambertMaterial({ color: '#3a2614' });
  const trunk = instanced(trunkGeo, bark, trees,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 0.9 * t.s, t.z); o.scale.setScalar(t.s); });
  const crown = instanced(crownGeo, leaf, trees,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 3.0 * t.s, t.z); o.scale.set(t.s, t.s * 1.1, t.s); o.rotation.y = t.x * 3.1; }, () => pick(greens, r()));
  const scrubGreens = ['#4a5a32', '#3a6a40', '#5a6a3a'];
  const bush = instanced(crownGeo, leaf, bushes,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 0.7 * t.s, t.z); o.scale.set(t.s * 0.75, t.s * 0.5, t.s * 0.75); o.rotation.y = t.z * 2.3; }, () => pick(scrubGreens, r()));
  // the woods: far out the land colours already show them, and single trees become dark specks
  const woodTrunk = instanced(trunkGeo, bark, woods,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 0.9 * t.s, t.z); o.scale.setScalar(t.s); });
  const woodCrown = instanced(crownGeo, leaf, woods,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 3.0 * t.s, t.z); o.scale.set(t.s, t.s * 1.1, t.s); o.rotation.y = t.x * 3.1; }, () => pick(greens, r()));
  // the gardens between the houses (gardens.js): fruit trees in rows in the orchards, now and then
  // one on a lawn, a yard or bare earth; not on a plot's border, not by a wall, not in a park
  const GD = CONFIG.gardens, yardTrees = [];
  if (world.gardens) {
    const greens = world.green.map((g) => {
      const xs = g.pts.map((p) => p[0]), zs = g.pts.map((p) => p[1]);
      return { pts: g.pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    });
    const inGreen = (x, z) => greens.some((g) => x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1 && pointInPolygon(x, z, g.pts));
    const S = GD.treeStep;
    for (let x = Math.ceil(B.x0 / S) * S; x < B.x1 && yardTrees.length < GD.maxTrees; x += S) for (let z = Math.ceil(B.z0 / S) * S; z < B.z1; z += S) {
      const at = world.gardens.kindAt(x, z);
      if (!at || at.edge < 1.5 || r() >= GD.trees[at.kind]) continue;
      if (!free(x, z) || inLot(x, z) || inGreen(x, z)) continue;
      if ([[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].some(([dx, dz]) => inBuilding(x + dx, z + dz))) continue;
      yardTrees.push({ x, z, s: at.kind === 2 ? 0.55 + r() * 0.2 : 0.75 + r() * 0.3 });
    }
  }
  const yardTrunk = instanced(trunkGeo, bark, yardTrees,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 0.9 * t.s, t.z); o.scale.setScalar(t.s); });
  const yardCrown = instanced(crownGeo, leaf, yardTrees,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 3.0 * t.s, t.z); o.scale.set(t.s * 1.1, t.s, t.s * 1.1); o.rotation.y = t.z * 2.7; }, () => pick(GD.leaves, r()));
  const wild = [woodTrunk, woodCrown, bush, yardTrunk, yardCrown].filter(Boolean);   // only drawn up close
  for (const m of [trunk, crown, ...wild]) if (m) group.add(m);

  // ---- streetlamps: pole, arm, lamp head, glow and a pool of light ----
  // lamps along the paths through parks, on alternate sides, and in a ring round each open-air theatre
  const parkLamps = [];
  const parks = world.green.filter((g) => g.kind === 'park' || g.kind === 'garden').map((g) => {
    const xs = g.pts.map((p) => p[0]), zs = g.pts.map((p) => p[1]);
    return { pts: g.pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  const inPark = (x, z) => parks.some((g) => x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1 && pointInPolygon(x, z, g.pts));
  for (const rd of world.roads) {
    if (rd.car || rd.aisle || rd.pts.length < 2) continue;
    let s = 0, next = P.parkLampEvery / 2, side = 1;
    for (let i = 1; i < rd.pts.length; i++) {
      const [ax, az] = rd.pts[i - 1], [bx, bz] = rd.pts[i], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.01) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len, o = rd.width / 2 + 0.5;
      for (; next <= s + len; next += P.parkLampEvery, side = -side) {
        const q = next - s, x = ax + ux * q - uz * o * side, z = az + uz * q + ux * o * side;
        if (inPark(x, z) && !inBuilding(x, z) && dry(x, z) && !roads.onAnyRoad(x, z, 1)) parkLamps.push({ x, z, face: [uz * side, -ux * side] });
      }
      s += len;
    }
  }
  for (const t of theatres) for (let k = 0; k < P.theatreLamps; k++) {
    const a = (k / P.theatreLamps) * Math.PI * 2 + 0.3, x = t.cx + Math.cos(a) * (t.R + 1.5), z = t.cz + Math.sin(a) * (t.R + 1.5);
    if (dry(x, z) && !inBuilding(x, z)) parkLamps.push({ x, z, face: [-Math.cos(a), -Math.sin(a)] });
  }
  const lamps = shore.lamps.filter((l) => !inBuilding(l.x, l.z))                 // the lakeside promenade
    .concat(parkLamps)
    .concat(roads.lamps.filter((l) => !inBuilding(l.x, l.z) && nearBuilding(l.x, l.z, P.lampReach))).slice(0, P.maxLamps);
  const H = 5.2, reach = 0.9;
  const head = new THREE.MeshBasicMaterial({ color: '#fff7e6' });
  const parts = [
    instanced(new THREE.BoxGeometry(0.16, H, 0.16), tint(new THREE.MeshLambertMaterial(), 'pole'), lamps, (l, o) => o.position.set(l.x, G(l.x, l.z) + H / 2, l.z)),
    instanced(new THREE.BoxGeometry(0.1, 0.1, 1), tint(new THREE.MeshLambertMaterial(), 'pole'), lamps,
      (l, o) => { o.position.set(l.x + l.face[0] * reach / 2, G(l.x, l.z) + H, l.z + l.face[1] * reach / 2); o.rotation.y = Math.atan2(l.face[0], l.face[1]); }),
    instanced(new THREE.BoxGeometry(0.45, 0.18, 0.55), head, lamps,
      (l, o) => { o.position.set(l.x + l.face[0] * reach, G(l.x, l.z) + H - 0.1, l.z + l.face[1] * reach); o.rotation.y = Math.atan2(l.face[0], l.face[1]); })
  ];
  for (const m of parts) if (m) group.add(m);
  const glowTex = glowTexture();
  const gp = new Float32Array(lamps.length * 3);
  lamps.forEach((l, i) => gp.set([l.x + l.face[0] * reach, G(l.x, l.z) + H - 0.3, l.z + l.face[1] * reach], i * 3));
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  const glowMat = new THREE.PointsMaterial({ map: glowTex, color: '#ffd890', size: 9, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Points(glowGeo, glowMat);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffcf80', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = instanced(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), poolMat, lamps,
    (l, o) => { const x = l.x + l.face[0] * 1.6, z = l.z + l.face[1] * 1.6; o.position.set(x, G(x, z) + 0.4, z); });
  if (lamps.length) group.add(glow);
  if (pools) group.add(pools);

  // ---- rooftop units: air conditioners, water tanks, antennas ----
  const ac = roofSpots.filter((s) => s.r < 0.5), tank = roofSpots.filter((s) => s.r >= 0.5 && s.r < 0.8), mast = roofSpots.filter((s) => s.r >= 0.8);
  const roofParts = [
    instanced(new THREE.BoxGeometry(1.2, 0.8, 0.9), tint(new THREE.MeshLambertMaterial(), 'acUnit'), ac, (s, o) => { o.position.set(s.x, s.y + 0.4, s.z); o.rotation.y = s.r * 20; }),
    instanced(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 8), tint(new THREE.MeshLambertMaterial(), 'tank'), tank, (s, o) => o.position.set(s.x, s.y + 0.7, s.z)),
    instanced(new THREE.BoxGeometry(0.08, 3, 0.08), tint(new THREE.MeshLambertMaterial(), 'mast'), mast, (s, o) => o.position.set(s.x, s.y + 1.5, s.z)),
    instanced(new THREE.BoxGeometry(1.2, 0.06, 0.06), tint(new THREE.MeshLambertMaterial(), 'mast'), mast, (s, o) => { o.position.set(s.x, s.y + 2.6, s.z); o.rotation.y = s.r * 30; })
  ];
  for (const m of roofParts) if (m) group.add(m);

  // ---- parked cars: along streets and in car parks ----
  const cars = aisleCars.concat(roads.parked.filter((c) => !inBuilding(c.x, c.z)));
  for (const lot of world.parking) {
    if (lotsWithAisles.has(lot)) continue;                 // already filled along its aisles
    // rows lined up with the lot's longest side
    let best = 0, ux = 1, uz = 0;
    for (let i = 0; i < lot.length; i++) {
      const [ax, az] = lot[i], [bx, bz] = lot[(i + 1) % lot.length], len = Math.hypot(bx - ax, bz - az);
      if (len > best) { best = len; ux = (bx - ax) / len; uz = (bz - az) / len; }
    }
    const us = lot.map(([x, z]) => x * ux + z * uz), vs = lot.map(([x, z]) => -x * uz + z * ux);
    for (let u = Math.min(...us) + 1.5; u < Math.max(...us) - 1.2; u += 2.7) {
      for (let v = Math.min(...vs) + 3; v < Math.max(...vs) - 2.5; v += 6) {
        const x = u * ux - v * uz, z = u * uz + v * ux;
        if (r() > P.lotFill || !pointInPolygon(x, z, lot) || inBuilding(x, z)) continue;
        let edge = Infinity;
        for (let i = 0; i < lot.length; i++) edge = Math.min(edge, distToSegment(x, z, ...lot[i], ...lot[(i + 1) % lot.length]));
        if (edge > 1.4) cars.push({ x, z, rot: Math.atan2(-uz, ux) });
      }
    }
  }
  cars.length = Math.min(cars.length, P.maxCars);
  const carColor = cars.map(() => pick(CONFIG.cars, r()));
  const body = instanced(new THREE.BoxGeometry(1.8, 0.8, 4.2), new THREE.MeshLambertMaterial({ color: '#ffffff' }), cars,
    (c, o) => { o.position.set(c.x, G(c.x, c.z) + 0.55, c.z); o.rotation.y = c.rot; }, (c, i) => carColor[i]);
  const cabin = instanced(new THREE.BoxGeometry(1.6, 0.6, 2.2), tint(new THREE.MeshLambertMaterial(), 'cabin'), cars,
    (c, o) => { o.position.set(c.x, G(c.x, c.z) + 1.25, c.z); o.rotation.y = c.rot; });
  for (const m of [body, cabin]) if (m) group.add(m);

  // ---- pedestrians on the sidewalks, and more strolling along the lakeside promenade ----
  const line = (pts) => {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, len: cum[cum.length - 1] };
  };
  const lines = roads.walks.map(line).filter((l) => l.len > 15), prom = shore.walks.map(line).filter((l) => l.len > 15);
  const promLen = prom.reduce((n, l) => n + l.len, 0);
  const onPromenade = () => { let s = r() * promLen; for (const l of prom) { if (s < l.len) return l; s -= l.len; } return prom[prom.length - 1]; };
  const people = [];
  for (let i = 0; i < P.pedestrians + (prom.length ? P.strollers : 0) && (lines.length || prom.length); i++) {
    const line = i >= P.pedestrians || !lines.length ? onPromenade() : lines[Math.floor(r() * lines.length)];
    people.push({ line, s: r() * line.len, v: (1.1 + r() * 0.5) * (r() < 0.5 ? -1 : 1), color: pick(CONFIG.people, r()), x: 0, z: 0 });
  }
  const walkers = people.length ? new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.7, 0.5).translate(0, 0.85 + 0.12, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), people.length) : null;
  if (walkers) {
    people.forEach((p, i) => walkers.setColorAt(i, col.set(p.color)));
    walkers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(walkers);
  }
  function placePeople(dt) {
    if (!walkers) return;
    people.forEach((p, i) => {
      p.s += p.v * dt;
      if (p.s < 0 || p.s > p.line.len) { p.v = -p.v; p.s = Math.max(0, Math.min(p.line.len, p.s)); }
      const { pts, cum } = p.line;
      let k = 1;
      while (k < cum.length - 1 && cum[k] < p.s) k++;
      const t = (p.s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
      const px = pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pz = pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t;
      tmp.position.set(px, G(px, pz) + 0.25, pz);         // on top of the paving
      tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix();
      walkers.setMatrixAt(i, tmp.matrix);
    });
    walkers.instanceMatrix.needsUpdate = true;
  }
  placePeople(0);

  let lampsOn = true, lampPoolsOn = true;
  const counts = { trees: trees.length + woods.length + bushes.length + yardTrees.length, lamps: lamps.length, cars: cars.length, people: people.length, roofProps: roofSpots.length };
  return {
    group, counts, lamps,
    update(dt) { if (walkers?.visible) placePeople(dt); },
    // k is 0 at the farthest zoom and 1 at the closest; ppm is picture pixels per metre.
    // Glows stay small when zoomed out, and things too small to see are not drawn.
    setZoom(k, ppm) {
      const [a, b] = CONFIG.lampGlow, D = CONFIG.detail;
      glowMat.size = Math.round(a + (b - a) * k);
      if (walkers) walkers.visible = ppm >= D.people;
      for (const m of [body, cabin]) if (m) m.visible = ppm >= D.cars;
      for (const m of roofParts) if (m) m.visible = ppm >= D.roofProps;
      for (const m of wild) m.visible = ppm >= D.woods;
      lampPoolsOn = ppm >= D.lampPools;
      if (pools) pools.visible = lampPoolsOn && lampsOn;
    },
    setMood(m) {
      head.color.set(m.lamps > 0 ? '#fff7e6' : '#9aa3ad');
      lampsOn = m.lamps > 0;
      glow.visible = lampsOn; if (pools) pools.visible = lampsOn && lampPoolsOn;
    }
  };
}
