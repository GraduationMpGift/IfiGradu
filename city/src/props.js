// Everything that repeats, each kind drawn as one InstancedMesh: trees, streetlamps (with a glow
// and a pool of light on the ground), rooftop units, parked cars, and pedestrians on the sidewalks.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, pick } from './random.js';
import { pointInPolygon, distToSegment, signedArea } from './project.js';

const tmp = new THREE.Object3D(), col = new THREE.Color();

function instanced(geo, mat, items, place, color) {
  if (!items.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    tmp.position.set(0, 0, 0); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1);
    place(it, tmp); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix);
    if (color) m.setColorAt(i, col.set(color(it, i)));
  });
  m.instanceMatrix.needsUpdate = true;
  return m;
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

export function buildProps(world, roads, roofSpots, mood) {
  const P = CONFIG.props, group = new THREE.Group(), r = rng(1234);

  // ---- what is already taken: buildings and all roads ----
  const CELL = 20, bgrid = new Map(), sgrid = new Map();
  const cells = (x0, z0, x1, z1, f) => { for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) f(cx + ',' + cz); };
  for (const b of world.buildings) {
    const xs = b.pts.map((p) => p[0]), zs = b.pts.map((p) => p[1]);
    cells(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (k) => { if (!bgrid.has(k)) bgrid.set(k, []); bgrid.get(k).push(b.pts); });
  }
  for (const rd of world.roads) for (let i = 0; i < rd.pts.length - 1; i++) {
    const [ax, az] = rd.pts[i], [bx, bz] = rd.pts[i + 1], pad = rd.width / 2 + 3;
    const seg = { ax, az, bx, bz, w: rd.width + (rd.sidewalk ? CONFIG.roads.sidewalk * 2 : 0) };
    cells(Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad, (k) => { if (!sgrid.has(k)) sgrid.set(k, []); sgrid.get(k).push(seg); });
  }
  const at = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  const inBuilding = (x, z) => (bgrid.get(at(x, z)) ?? []).some((pts) => pointInPolygon(x, z, pts));
  const onPaving = (x, z, pad = 0.5) => (sgrid.get(at(x, z)) ?? []).some((s) => distToSegment(x, z, s.ax, s.az, s.bx, s.bz) < s.w / 2 + pad);
  const free = (x, z) => !inBuilding(x, z) && !onPaving(x, z);

  // ---- trees: parks, along primary roads, single mapped trees ----
  const trees = [];
  for (const g of world.green) {
    if (g.kind === 'pitch') continue;
    const area = Math.abs(signedArea(g.pts));
    const want = Math.floor(area / (g.kind === 'forest' ? P.parkTreeArea / 2.5 : P.parkTreeArea));
    const xs = g.pts.map((p) => p[0]), zs = g.pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    for (let k = 0, tries = 0; k < want && tries < want * 4 && trees.length < P.maxTrees; tries++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (!pointInPolygon(x, z, g.pts) || !free(x, z)) continue;
      trees.push({ x, z, s: 0.8 + r() * 0.55 }); k++;
    }
  }
  for (const t of roads.roadTrees) if (!inBuilding(t.x, t.z) && trees.length < P.maxTrees) trees.push({ x: t.x, z: t.z, s: 0.75 + r() * 0.3 });
  for (const [x, z] of world.trees) trees.push({ x, z, s: 1.1 });
  const greens = ['#1f4430', '#2e5c3c', '#44784b', '#143023', '#2e5c3c'];
  const trunk = instanced(new THREE.CylinderGeometry(0.15, 0.22, 1.8, 5), new THREE.MeshLambertMaterial({ color: '#3a2614' }), trees,
    (t, o) => { o.position.set(t.x, 0.9 * t.s, t.z); o.scale.setScalar(t.s); });
  const crown = instanced(new THREE.IcosahedronGeometry(1.7, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), trees,
    (t, o) => { o.position.set(t.x, 3.0 * t.s, t.z); o.scale.set(t.s, t.s * 1.1, t.s); o.rotation.y = t.x * 3.1; }, () => pick(greens, r()));
  for (const m of [trunk, crown]) if (m) group.add(m);

  // ---- streetlamps: pole, arm, lamp head, glow and a pool of light ----
  const lamps = roads.lamps.filter((l) => !inBuilding(l.x, l.z)).slice(0, P.maxLamps);
  const H = 5.2, reach = 0.9;
  const head = new THREE.MeshBasicMaterial({ color: '#fff7e6' });
  const parts = [
    instanced(new THREE.BoxGeometry(0.16, H, 0.16), new THREE.MeshLambertMaterial({ color: '#2c303b' }), lamps, (l, o) => o.position.set(l.x, H / 2, l.z)),
    instanced(new THREE.BoxGeometry(0.1, 0.1, 1), new THREE.MeshLambertMaterial({ color: '#2c303b' }), lamps,
      (l, o) => { o.position.set(l.x + l.face[0] * reach / 2, H, l.z + l.face[1] * reach / 2); o.rotation.y = Math.atan2(l.face[0], l.face[1]); }),
    instanced(new THREE.BoxGeometry(0.45, 0.18, 0.55), head, lamps,
      (l, o) => { o.position.set(l.x + l.face[0] * reach, H - 0.1, l.z + l.face[1] * reach); o.rotation.y = Math.atan2(l.face[0], l.face[1]); })
  ];
  for (const m of parts) if (m) group.add(m);
  const glowTex = glowTexture();
  const gp = new Float32Array(lamps.length * 3);
  lamps.forEach((l, i) => gp.set([l.x + l.face[0] * reach, H - 0.3, l.z + l.face[1] * reach], i * 3));
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  const glowMat = new THREE.PointsMaterial({ map: glowTex, color: '#ffd890', size: 9, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Points(glowGeo, glowMat);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffcf80', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = instanced(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), poolMat, lamps,
    (l, o) => o.position.set(l.x + l.face[0] * 1.6, 0.16, l.z + l.face[1] * 1.6));
  if (lamps.length) group.add(glow);
  if (pools) group.add(pools);

  // ---- rooftop units: air conditioners, water tanks, antennas ----
  const ac = roofSpots.filter((s) => s.r < 0.5), tank = roofSpots.filter((s) => s.r >= 0.5 && s.r < 0.8), mast = roofSpots.filter((s) => s.r >= 0.8);
  const roofParts = [
    instanced(new THREE.BoxGeometry(1.2, 0.8, 0.9), new THREE.MeshLambertMaterial({ color: '#bccbe2' }), ac, (s, o) => { o.position.set(s.x, s.y + 0.4, s.z); o.rotation.y = s.r * 20; }),
    instanced(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 8), new THREE.MeshLambertMaterial({ color: '#e8ecf5' }), tank, (s, o) => o.position.set(s.x, s.y + 0.7, s.z)),
    instanced(new THREE.BoxGeometry(0.08, 3, 0.08), new THREE.MeshLambertMaterial({ color: '#50566a' }), mast, (s, o) => o.position.set(s.x, s.y + 1.5, s.z)),
    instanced(new THREE.BoxGeometry(1.2, 0.06, 0.06), new THREE.MeshLambertMaterial({ color: '#50566a' }), mast, (s, o) => { o.position.set(s.x, s.y + 2.6, s.z); o.rotation.y = s.r * 30; })
  ];
  for (const m of roofParts) if (m) group.add(m);

  // ---- parked cars: along streets and in car parks ----
  const cars = roads.parked.filter((c) => !inBuilding(c.x, c.z));
  for (const lot of world.parking) {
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
    (c, o) => { o.position.set(c.x, 0.55, c.z); o.rotation.y = c.rot; }, (c, i) => carColor[i]);
  const cabin = instanced(new THREE.BoxGeometry(1.6, 0.6, 2.2), new THREE.MeshLambertMaterial({ color: '#1c2a4a' }), cars,
    (c, o) => { o.position.set(c.x, 1.25, c.z); o.rotation.y = c.rot; });
  for (const m of [body, cabin]) if (m) group.add(m);

  // ---- pedestrians on the sidewalks ----
  const lines = roads.walks.map((pts) => {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, len: cum[cum.length - 1] };
  }).filter((l) => l.len > 15);
  const people = [];
  for (let i = 0; i < P.pedestrians && lines.length; i++) {
    const line = lines[Math.floor(r() * lines.length)];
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
      tmp.position.set(pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, 0, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t);
      tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix();
      walkers.setMatrixAt(i, tmp.matrix);
    });
    walkers.instanceMatrix.needsUpdate = true;
  }
  placePeople(0);

  const counts = { trees: trees.length, lamps: lamps.length, cars: cars.length, people: people.length, roofProps: roofSpots.length };
  return {
    group, counts,
    update(dt) { placePeople(dt); },
    // glows stay small when zoomed out: k is 0 at the farthest zoom, 1 at the closest
    setZoom(k) { const [a, b] = CONFIG.lampGlow; glowMat.size = Math.round(a + (b - a) * k); },
    setMood(m) {
      head.color.set(m.lamps > 0 ? '#fff7e6' : '#9aa3ad');
      glow.visible = m.lamps > 0; if (pools) pools.visible = m.lamps > 0;
    }
  };
}
