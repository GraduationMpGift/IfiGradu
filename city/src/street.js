// A shopping street, made from a mapped pedestrian street (after the photo of Ερμού): the stone
// paving gets its two red brick lines; every wall along the street gets shopfronts on the ground
// floor (framed shop windows with goods inside, a glass door, a coloured sign band, some small
// awnings and hanging blade signs); people stroll up and down and stop at the windows. At night
// the windows glow, their light spills onto the paving, and strings of warm lights zig-zag across.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, pick } from './random.js';
import { pointInPolygon, distToSegment } from './project.js';
import { instanced } from './props.js';

const PPM = 8;   // pixels per metre of the shopfront pictures

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function pixelTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function glowTexture() {
  const c = canvas(64, 64), g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.4, 'rgba(255,255,255,0.4)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// The street's centre line: the pieces of the mapped way joined end to end.
function centreLine(world, way) {
  const pieces = world.roads.filter((r) => r.id === way).map((r) => r.pts.slice());
  if (!pieces.length) return null;
  let line = pieces.shift();
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
  while (pieces.length) {
    const i = pieces.findIndex((p) => same(p[0], line[line.length - 1]) || same(p[p.length - 1], line[0]));
    if (i < 0) break;
    const p = pieces.splice(i, 1)[0];
    line = same(p[0], line[line.length - 1]) ? line.concat(p.slice(1)) : p.concat(line.slice(1));
  }
  return line;
}

// One wall's shopfronts as a picture, by day or by night: units of `unit` metres, each a framed
// window, a door, and a sign band above.
function shopfronts(len, shops, night) {
  const S = CONFIG.street, H = S.height, w = Math.max(1, Math.round(len * PPM)), h = Math.round(H * PPM);
  const c = canvas(w, h), g = c.getContext('2d');
  const X = (s) => Math.round(s * PPM), Y = (y) => Math.round((H - y) * PPM);
  const rect = (s0, y0, s1, y1, col) => { g.fillStyle = col; g.fillRect(X(s0), Y(y1), Math.max(1, X(s1) - X(s0)), Math.max(1, Y(y0) - Y(y1))); };
  for (const sh of shops) {
    const a = sh.s0, b = sh.s1, wide = b - a;
    rect(a, 0, b, H, sh.plaster);
    rect(a + 0.15, 2.75, b - 0.15, 3.25, sh.sign);                                       // sign band
    for (let s = a + 0.5; s < b - 0.6; s += 0.45) rect(s, 2.92, s + 0.25, 3.05, night ? '#fff7e6' : '#f4f1ea');   // its letters
    const door = wide > 2.6, w1 = door ? b - 1.4 : b - 0.25;
    rect(a + 0.25, 0.2, w1, 2.55, S.frame);                                              // window frame
    rect(a + 0.37, 0.45, w1 - 0.12, 2.43, night ? S.lit : S.glass);                     // the glass
    for (let s = a + 0.55; s < w1 - 0.4; s += 0.55) {                                    // goods on show
      rect(s, 0.6, s + 0.3, 0.95 + ((s * 7) % 0.6), sh.goods[Math.floor(s * 3) % sh.goods.length]);
      rect(s + 0.05, 1.5, s + 0.25, 1.7 + ((s * 5) % 0.4), sh.goods[Math.floor(s * 5 + 1) % sh.goods.length]);
    }
    if (!night) for (let k = 0; k < (w1 - a) * PPM; k += 7) rect(a + 0.4 + k / PPM, 2.1 - (k % 14) / PPM / 2, a + 0.45 + k / PPM, 2.35 - (k % 14) / PPM / 2, S.shine);   // reflections
    if (door) {
      rect(b - 1.2, 0, b - 0.3, 2.5, S.frame);
      rect(b - 1.1, 0.05, b - 0.4, 2.4, night ? S.lit : S.inside);
      rect(b - 0.55, 1.1, b - 0.48, 1.4, '#c9c2b8');
    }
    rect(a, 0, b, 0.2, S.kick);
  }
  return pixelTexture(c);
}

export function buildStreet(place, world, terrain, places = []) {
  const S = CONFIG.street, G = terrain.heightAt, group = new THREE.Group(), r = rng(place.seed * 4517);
  const road = world.roads.find((x) => x.id === place.way), line = road && centreLine(world, place.way);
  if (!line || line.length < 2) return null;
  const W = road.width, glow = glowTexture();
  const nightOnly = [], detail = [], dayNight = [];
  // no shopfronts or light strings where a club stands (club.js)
  const clubs = places.filter((p) => p.kind === 'club').map((p) => p.at);
  const byClub = (x, z, d) => clubs.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < d);

  // ---- the centre line, densified, with positions along it ----
  const pts = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let k = 1; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  // where along the street (s metres from its start), and which way it runs there
  const at = (s) => {
    s = Math.max(0, Math.min(total, s));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const q = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    return { x: ax + (bx - ax) * q, z: az + (bz - az) * q, ux: (bx - ax) / len, uz: (bz - az) / len };
  };
  const side = (s, o) => { const a = at(s); return [a.x - a.uz * o, a.z + a.ux * o]; };   // o metres to the left
  const nearest = (x, z) => {
    let best = { d: Infinity, s: 0 };
    for (let i = 1; i < pts.length; i++) {
      const d = distToSegment(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
      if (d < best.d) best = { d, s: cum[i - 1] };
    }
    return { ...best, ...at(best.s) };
  };

  // ---- the two red brick lines in the paving, drawn over it like the road paint ----
  const brick = [];
  for (const o of [-(W / 2 - S.brickInset), W / 2 - S.brickInset]) {
    for (let s = 0; s < total - 0.01; s += 1) {
      const s1 = Math.min(total, s + 1), h = S.brickWidth / 2;
      const q = [side(s, o - h), side(s1, o - h), side(s1, o + h), side(s, o + h)].map(([x, z]) => [x, G(x, z) + 0.4, z]);
      brick.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
    }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(brick, 3));
  bg.setAttribute('normal', new THREE.Float32BufferAttribute(brick.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  const bm = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ color: S.brick, side: THREE.DoubleSide, depthWrite: false }));
  bm.renderOrder = 9;                                   // after the road layers (roads.js)
  group.add(bm);

  // ---- shopfronts on the walls along the street ----
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), pad = W / 2 + S.reach + 10;
  const box = { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, z0: Math.min(...zs) - pad, z1: Math.max(...zs) + pad };
  const near = world.buildings.filter((b) => b.pts.some(([x, z]) => x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1));
  const inBuilding = (x, z) => near.some((b) => pointInPolygon(x, z, b.pts));
  const awnings = new Map(), blades = [], pools = [];
  const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...extra });
  const quad = (out, a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const b of near) {
    for (let i = 0; i < b.pts.length; i++) {
      const [ax, az] = b.pts[i], [cx, cz] = b.pts[(i + 1) % b.pts.length], len = Math.hypot(cx - ax, cz - az);
      if (len < 2) continue;
      const ux = (cx - ax) / len, uz = (cz - az) / len, mx = (ax + cx) / 2, mz = (az + cz) / 2, m = nearest(mx, mz);
      if (m.d > W / 2 + S.reach || Math.abs(ux * m.ux + uz * m.uz) < 0.7) continue;            // near and along the street
      if (nearest(ax, az).d > W / 2 + S.reach + 1.5 || nearest(cx, cz).d > W / 2 + S.reach + 1.5) continue;
      let nx = -uz, nz = ux;
      if (nx * (m.x - mx) + nz * (m.z - mz) < 0) { nx = -nx; nz = -nz; }                       // facing the street
      if (inBuilding(mx + nx * 0.8, mz + nz * 0.8)) continue;                                     // another house in front
      if (clubs.some(([qx, qz]) => distToSegment(qx, qz, ax, az, cx, cz) < S.clubClear)) continue;
      // the wall's shops, a few metres each
      const count = Math.max(1, Math.round(len / S.unit)), shops = [];
      for (let k = 0; k < count; k++) {
        shops.push({ s0: (len * k) / count, s1: (len * (k + 1)) / count, plaster: pick(S.plaster, r()), sign: pick(S.signs, r()),
          goods: [pick(S.goods, r()), pick(S.goods, r()), pick(S.goods, r())], awning: r() < S.awnings ? pick(S.awningColours, r()) : null, blade: r() < S.bladeSigns });
      }
      // the picture on the wall, from the wall's end a (s = 0) to c; just out from it
      const day = shopfronts(len, shops, false), night = shopfronts(len, shops, true);
      const mat = new THREE.MeshLambertMaterial({ map: day, side: THREE.DoubleSide });
      const P = (s, out, y) => { const x = ax + ux * s + nx * out, z = az + uz * s + nz * out; return [x, G(x, z) + y, z]; };
      const pos = [], uv = [];
      quad(pos, P(0, 0.05, -0.3), P(len, 0.05, -0.3), P(len, 0.05, S.height), P(0, 0.05, S.height));
      uv.push(0, -0.3 / S.height, 1, -0.3 / S.height, 1, 1, 0, -0.3 / S.height, 1, 1, 0, 1);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      day.wrapT = night.wrapT = THREE.ClampToEdgeWrapping;
      group.add(new THREE.Mesh(g, mat));
      dayNight.push((isNight) => {
        mat.map = isNight ? night : day; mat.emissiveMap = isNight ? night : null;
        mat.emissive.set(isNight ? '#ffffff' : '#000000'); mat.needsUpdate = true;
      });
      for (const sh of shops) {
        const mid = (sh.s0 + sh.s1) / 2;
        if (sh.awning) {                                  // a small sloping awning with a hanging edge
          const a0 = sh.s0 + 0.2, a1 = sh.s1 - 0.2, list = awnings.get(sh.awning) ?? [];
          quad(list, P(a0, 0.05, 2.7), P(a1, 0.05, 2.7), P(a1, S.awningDepth, 2.35), P(a0, S.awningDepth, 2.35));
          quad(list, P(a0, S.awningDepth, 2.35), P(a1, S.awningDepth, 2.35), P(a1, S.awningDepth, 2.1), P(a0, S.awningDepth, 2.1));
          awnings.set(sh.awning, list);
        }
        if (sh.blade) { const [x, y, z] = P(sh.s1 - 0.3, 0.5, 3.4); blades.push({ x, y, z, rot: Math.atan2(nx, nz), c: pick(S.signs.concat(S.goods), r()) }); }
        const [px, , pz] = P(mid, 1.6, 0); pools.push({ x: px, z: pz });
      }
    }
  }
  for (const [colour, list] of awnings) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, lambert(colour)));
  }
  const bladeMesh = instanced(new THREE.BoxGeometry(0.1, 0.7, 0.9), new THREE.MeshBasicMaterial({ color: '#ffffff' }), blades,
    (it, o) => { o.position.set(it.x, it.y, it.z); o.rotation.y = it.rot; }, (it) => it.c);
  if (bladeMesh) group.add(bladeMesh);
  // the windows' light on the paving at night
  const poolMesh = instanced(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glow, color: S.lit, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), pools,
    (it, o) => o.position.set(it.x, G(it.x, it.z) + 0.45, it.z));
  if (poolMesh) { group.add(poolMesh); nightOnly.push(poolMesh); }

  // ---- strings of warm lights zig-zagging across the street, high up ----
  const bulbs = [];
  for (let s = S.lightsEvery / 2; s + S.lightsEvery / 2 < total; s += S.lightsEvery) {
    const [ax, az] = side(s, W / 2 + 0.3), [bx, bz] = side(s + S.lightsEvery / 2, -(W / 2 + 0.3));
    if (byClub(ax, az, S.clubClear + 4) || byClub(bx, bz, S.clubClear + 4)) continue;
    const ay = G(ax, az) + S.lightHeight, by = G(bx, bz) + S.lightHeight, n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / S.bulbEvery));
    for (let k = 0; k <= n; k++) { const q = k / n; bulbs.push(new THREE.Vector3(ax + (bx - ax) * q, ay + (by - ay) * q - Math.sin(q * Math.PI) * 0.6, az + (bz - az) * q)); }
  }
  if (bulbs.length) {
    const g = new THREE.BufferGeometry().setFromPoints(bulbs);
    const core = new THREE.Points(g, new THREE.PointsMaterial({ color: S.bulb, size: 1, sizeAttenuation: false }));
    const halo = new THREE.Points(g, new THREE.PointsMaterial({ map: glow, color: S.bulb, size: 4, sizeAttenuation: false, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
    group.add(core, halo); nightOnly.push(core, halo);
  }

  // ---- people strolling, now and then stopping at a window ----
  const people = Array.from({ length: S.walkers }, () => {
    const lane = (r() * 2 - 1) * (W / 2 - 0.7);
    return { s: r() * total, lane, v: (S.walkSpeed[0] + r() * (S.walkSpeed[1] - S.walkSpeed[0])) * (r() < 0.5 ? -1 : 1), wait: 0, c: pick(CONFIG.people, r()) };
  });
  const walkers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.7, 0.5).translate(0, 0.85 + 0.12, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), people.length);
  const tmp = new THREE.Object3D(), col = new THREE.Color();
  people.forEach((p, i) => walkers.setColorAt(i, col.set(p.c)));
  walkers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  walkers.frustumCulled = false;
  group.add(walkers); detail.push(walkers);
  const movePeople = (dt) => {
    people.forEach((p, i) => {
      if (p.wait > 0) p.wait -= dt;
      else {
        p.s += p.v * dt;
        if (p.s < 0 || p.s > total) { p.v = -p.v; p.s = Math.max(0, Math.min(total, p.s)); }
        if (Math.abs(p.lane) > W / 2 - 1.2 && r() < S.browse * dt) p.wait = 2 + r() * 4;   // a look in the window
      }
      const [x, z] = side(p.s, p.lane);
      tmp.position.set(x, G(x, z) + 0.25, z); tmp.rotation.set(0, 0, 0); tmp.updateMatrix();
      walkers.setMatrixAt(i, tmp.matrix);
    });
    walkers.instanceMatrix.needsUpdate = true;
  };
  movePeople(0);

  for (const m of detail) m.visible = false;
  return {
    group,
    update(dt) { if (walkers.visible) movePeople(dt); },
    setZoom(ppm) { const on = ppm >= CONFIG.detail.people; for (const m of detail) m.visible = on; },
    setMood(m) { const night = m.lamps > 0; for (const f of dayNight) f(night); for (const o of nightOnly) o.visible = night; }
  };
}
