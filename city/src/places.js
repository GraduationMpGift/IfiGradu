// Places put on the map by hand. For now: the café (after the photos of Σουλάτσο) and the strip of
// square in front of it. The café is the ground floor of a block, not a pavilion: big glass
// shopfronts in dark frames (a brick wall and pendant lamps inside), a stone pillar, the block's
// balconies above, a big red awning on one side and a green glass canopy on dark steel on the other,
// a round drum sign and black wall lanterns. Under the awning, tables and red chairs on green
// artificial grass, at street level; a string of little green lights along the awning's edge;
// motorbikes parked at the end. Then, out from the café as in the photo: a curb, a grass strip with
// plane trees and benches facing the walk, a flagstone walk along the park with lamps, and on the
// park side a few purple-leaved trees and a little playhouse. People sit at the tables, a waiter
// goes in and out, people walk along the walk.
// A place is given by a point (the x and z the mouse shows); the café finds the nearest wall there
// and is built against it.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, pick } from './random.js';
import { pointInPolygon, distToSegment } from './project.js';
import { instanced } from './props.js';
import { tileMaterial } from './roads.js';
import { tint } from './tints.js';
import { buildStreet } from './street.js';
import { buildClub } from './club.js';
import { buildBakery } from './bakery.js';
import { buildFountain } from './fountain.js';

export const PLACES = [
  // Σουλάτσο, at the foot of the big block by the north lakeside park (E6)
  { kind: 'cafe', at: [-505, -752], length: 18, seed: 1 },
  // Ερμού, the pedestrian shopping street of the old town (OpenStreetMap way), as in its photo
  { kind: 'street', way: 160059519, seed: 2 },
  // a little night club at the foot of Ερμού, by 11ης Νοεμβρίου
  { kind: 'club', at: [-625, -691], seed: 3 },
  // the bakery Υφαντίδης on the corner of Αθανασίου Διάκου and Γραβιάς (memory spot 06)
  { kind: 'bakery', at: [-1079, -454], seed: 4 },
  // the round fountain in the park west of the lakeside road
  { kind: 'fountain', at: [-729, -501], seed: 5 }
];

const PPM = 8;   // pixels per metre of the hand-drawn shopfront and sign pictures



// ---------------------------------------------------------------- pictures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function pixelTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// The shopfront, L metres wide and H high, by day or by night. Laid out left to right: glass bays
// (the part under the awning), a stone pillar, then the door and more glass (under the canopy).
function shopfront(L, H, layout, night) {
  const w = Math.round(L * PPM), h = Math.round(H * PPM), c = canvas(w, h), g = c.getContext('2d');
  const C = CONFIG.cafe.front, X = (s) => Math.round((s + L / 2) * PPM), Y = (y) => Math.round((H - y) * PPM);
  const rect = (s0, y0, s1, y1, col) => { g.fillStyle = col; g.fillRect(X(s0), Y(y1), X(s1) - X(s0), Y(y0) - Y(y1)); };
  // plaster, and the fascia band over the glass (dark green under the canopy)
  rect(-L / 2, 0, L / 2, H, C.plaster);
  rect(layout.pillar[1], 3.3, L / 2, 3.9, C.fascia);
  // glass bays
  const bay = (s0, s1, door = false) => {
    rect(s0, 0.15, s1, 3.3, C.frame);                                 // the frame all round
    const gx0 = s0 + 0.12, gx1 = s1 - 0.12, gy0 = 0.3, gy1 = 3.18;
    if (night) {
      rect(gx0, gy0, gx1, gy1, C.lit);                                 // warm room
      rect(gx0, gy0, gx1, 1.4, C.brickLit);                            // brick wall at the back
      for (let s = gx0 + 0.4; s < gx1 - 0.2; s += 1.1) rect(s, 2.55, s + 0.25, 2.8, C.lamp);   // pendant lamps
      for (let s = gx0 + 0.3; s < gx1 - 0.3; s += 0.9) rect(s, 0.3, s + 0.35, 0.95, C.chairLit);   // chairs inside
    } else {
      rect(gx0, gy0, gx1, gy1, C.glass);
      rect(gx0, gy0, gx1, 1.3, C.inside);                              // the room, darker low down
      for (let s = gx0 + 0.3; s < gx1 - 0.3; s += 0.9) rect(s, 0.3, s + 0.3, 0.85, C.chair);   // red chairs inside
      // a reflection: light diagonal streaks
      g.fillStyle = C.shine;
      for (let k = 0; k < (gx1 - gx0) * PPM; k++) {
        const x = X(gx0) + k, y = Y(gy1) + Math.round(k * 0.9) % Math.max(1, Y(gy0) - Y(gy1));
        if (k % 9 < 3) g.fillRect(x, y, 1, 3);
      }
    }
    // mullions every 1.3 m, and a transom
    for (let s = gx0 + 1.3; s < gx1 - 0.3; s += 1.3) rect(s - 0.05, gy0, s + 0.05, gy1, C.frame);
    rect(gx0, 2.3, gx1, 2.38, C.frame);
    if (door) rect(s0 + 0.35, 1.2, s0 + 0.45, 1.6, C.handle);
  };
  bay(-L / 2 + 0.3, layout.pillar[0]);
  bay(layout.door[0], layout.door[1], true);
  bay(layout.door[1] + 0.15, L / 2 - 0.3);
  // the stone pillar
  rect(layout.pillar[0], 0, layout.pillar[1], 3.3, C.stone);
  for (let y = 0.4; y < 3.3; y += 0.55) rect(layout.pillar[0], y, layout.pillar[1], y + 0.05, C.stoneJoint);
  rect(-L / 2, 0, L / 2, 0.15, C.kick);                                // the plinth
  return pixelTexture(c);
}

// The round drum sign's face: a white ring, a red ring, the green middle with a white name band.
function signFace() {
  const n = 32, c = canvas(n, n), g = c.getContext('2d'), F = CONFIG.cafe.sign;
  const ring = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(n / 2, n / 2, r, 0, Math.PI * 2); g.fill(); };
  ring(16, F.rim); ring(14, F.white); ring(12, F.red); ring(10, F.green);
  g.fillStyle = F.white; g.fillRect(6, 14, 20, 4);
  g.fillStyle = F.red; for (let x = 7; x < 25; x += 2) g.fillRect(x, 15, 1, 2);   // the letters
  return pixelTexture(c);
}


// Irregular grey flagstones (the walk through the square), tiling: each pixel belongs to the nearest
// of a few scattered points, a stone each; the edges between stones are the joints.
function flagstones() {
  const n = 64, c = canvas(n, n), g = c.getContext('2d'), F = CONFIG.cafe.flags, r = rng(77);
  const pts = Array.from({ length: 26 }, () => ({ x: r() * n, y: r() * n, col: pick(F.stones, r()) }));
  const near = (x, y) => {
    let a = Infinity, b = Infinity, best = null;
    for (const p of pts) {
      const dx = Math.min(Math.abs(x - p.x), n - Math.abs(x - p.x)), dy = Math.min(Math.abs(y - p.y), n - Math.abs(y - p.y)), d = Math.hypot(dx, dy);
      if (d < a) { b = a; a = d; best = p; } else if (d < b) b = d;
    }
    return { p: best, edge: b - a < 1.3 };
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const { p, edge } = near(x + 0.5, y + 0.5);
    g.fillStyle = edge ? F.joint : p.col; g.fillRect(x, y, 1, 1);
  }
  const t = pixelTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------- building
export function buildPlaces(world, terrain, roads) {
  const G = terrain.heightAt, group = new THREE.Group(), C = CONFIG.cafe;
  const detail = [], nightOnly = [], dayNight = [], blocked = [], waiters = [], lamps = [], walks = [];
  // the shopping street, the club and the bakery are built in their own files
  const parts = [];
  for (const place of PLACES) {
    const make = { street: buildStreet, club: buildClub, bakery: buildBakery, fountain: buildFountain }[place.kind];
    const part = make?.(place, world, terrain, PLACES);
    if (part) { group.add(part.group); parts.push(part); blocked.push(...(part.blocked ?? [])); }
  }
  const glow = (() => {
    const c = canvas(64, 64), g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.4, 'rgba(255,255,255,0.4)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const inBuilding = (x, z) => world.buildings.some((b) => pointInPolygon(x, z, b.pts));

  for (const place of PLACES) {
    if (place.kind !== 'cafe') continue;
    const r = rng(place.seed * 7919);
    const [px, pz] = place.at;
    // the wall nearest the point
    let best = null;
    for (const b of world.buildings) {
      const pts = b.pts;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], c = pts[(i + 1) % pts.length], d = distToSegment(px, pz, a[0], a[1], c[0], c[1]);
        if (!best || d < best.d) best = { d, a, c, pts };
      }
    }
    if (!best || best.d > 30) continue;
    const [ax, az] = best.a, [cx, cz] = best.c, len = Math.hypot(cx - ax, cz - az);
    const ux = (cx - ax) / len, uz = (cz - az) / len;
    let nx = -uz, nz = ux;
    if (pointInPolygon((ax + cx) / 2 + nx, (az + cz) / 2 + nz, best.pts)) { nx = -nx; nz = -nz; }
    const L = Math.min(place.length, len - 1), D = C.depth, H = C.height, A = C.awningDepth, K = C.canopyDepth;
    const along = Math.max(L / 2 + 0.5, Math.min(len - L / 2 - 0.5, (px - ax) * ux + (pz - az) * uz));
    const ox = ax + ux * along, oz = az + uz * along;
    // s along the wall (-L/2 .. L/2), t out from it (the shopfront is at t = D). Out from the shop:
    // the café's sidewalk to tCurb, the grass strip to tWalk, the walk to tPark, then the park.
    const tCurb = D + C.terrace, tWalk = tCurb + C.verge, tPark = tWalk + C.walk;
    const XZ = (s, t) => [ox + ux * s + nx * t, oz + uz * s + nz * t];
    const ground = (s, t) => { const [x, z] = XZ(s, t); return G(x, z) + 0.36; };
    // the shop stands on the highest ground along its front; things outside stand on the ground
    const floor = Math.max(ground(-L / 2, D), ground(0, D), ground(L / 2, D));
    const P = (s, t, y = 0) => { const [x, z] = XZ(s, t); return new THREE.Vector3(x, floor + y, z); };
    const Pg = (s, t, y = 0) => { const [x, z] = XZ(s, t); return new THREE.Vector3(x, G(x, z) + 0.36 + y, z); };

    // how far the square's strips run along the block, each way: until they would cross a building
    // or a street, or reach C.reach
    const clear = (s) => [D + 1, tCurb + 1, (tWalk + tPark) / 2, tPark + 0.5].every((t) => {
      const [x, z] = XZ(s, t);
      return !inBuilding(x, z) && !roads.onAnyRoad(x, z, 0.3);
    });
    let sA = -L / 2 - 1, sB = L / 2 + 1;
    while (sA > -L / 2 - C.reach && clear(sA - 1)) sA -= 1;
    while (sB < L / 2 + C.reach && clear(sB + 1)) sB += 1;
    blocked.push([XZ(sA - 1, -0.5), XZ(sB + 1, -0.5), XZ(sB + 1, tPark + 1.5), XZ(sA - 1, tPark + 1.5)]);   // keep the park's random trees off

    // the shopfront layout along s: glass, pillar, door, glass
    const pillarAt = -L / 2 + L * 0.5;
    const layout = { pillar: [pillarAt, pillarAt + 0.8], door: [pillarAt + 1.0, pillarAt + 2.6] };
    const doorS = (layout.door[0] + layout.door[1]) / 2;

    // ---- geometry helpers ----
    const meshOf = (pos, material, uv) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, material);
      group.add(m);
      return m;
    };
    const quad = (out, a, b, c, d) => out.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray());
    const box = (out, s0, s1, t0, t1, y0, y1) => {
      quad(out, P(s0, t0, y1), P(s1, t0, y1), P(s1, t1, y1), P(s0, t1, y1));          // top
      quad(out, P(s0, t1, y0), P(s1, t1, y0), P(s1, t1, y1), P(s0, t1, y1));          // front
      quad(out, P(s1, t0, y0), P(s0, t0, y0), P(s0, t0, y1), P(s1, t0, y1));          // back
      quad(out, P(s0, t0, y0), P(s0, t1, y0), P(s0, t1, y1), P(s0, t0, y1));          // sides
      quad(out, P(s1, t1, y0), P(s1, t0, y0), P(s1, t0, y1), P(s1, t1, y1));
      quad(out, P(s0, t0, y0), P(s1, t0, y0), P(s1, t1, y0), P(s0, t1, y0));          // underside
    };
    const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...extra });
    // a surface lying on the ground (lift metres above it) over s0..s1, t0..t1, facing up; uv in
    // world metres / uvScale, for textures that line up across strips
    const drape = (s0, s1, t0, t1, lift, material, uvScale = 0) => {
      const pos = [], uv = [], ns = Math.max(1, Math.ceil(s1 - s0)), nt = Math.max(1, Math.ceil(t1 - t0));
      const v = (i, j) => { const [x, z] = XZ(s0 + ((s1 - s0) * i) / ns, t0 + ((t1 - t0) * j) / nt); return [x, G(x, z) + lift, z]; };
      for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) {
        for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) {
          const p = v(a, b); pos.push(...p);
          if (uvScale) uv.push(p[0] / uvScale, p[2] / uvScale);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (uvScale) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
      material.side = THREE.DoubleSide;
      const m = new THREE.Mesh(g, material);
      group.add(m);
      return m;
    };
    // a thin bar from a to b (steel frames, poles)
    const steel = lambert(C.steel);
    const bar = (a, b, w, mat = steel) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, w, a.distanceTo(b)), mat);
      m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b);
      group.add(m);
      return m;
    };

    // ---- the ground: the café's sidewalk, curbs, the grass strip, the flagstone walk ----
    drape(sA, sB, 0, tCurb, 0.355, tileMaterial('sidewalk', 'sidewalkGrout'));
    drape(sA, sB, tCurb, tWalk, 0.345, tint(new THREE.MeshLambertMaterial(), 'lawn'));
    drape(sA, sB, tWalk, tPark, 0.36, new THREE.MeshLambertMaterial({ map: flagstones() }), C.flags.size);
    const curb = tint(new THREE.MeshLambertMaterial(), 'curb');
    for (const t of [tCurb, tWalk, tPark]) drape(sA, sB, t - 0.12, t + 0.12, 0.42, curb);
    // green artificial grass under the awning and the canopy
    drape(-L / 2 + 0.2, L / 2 - 0.2, D, D + Math.min(A, K), 0.37, lambert(C.turf));

    // ---- the shop: the block's ground floor. A thin shell in front of the wall, the block's
    // balconies above it ----
    const shell = [];
    box(shell, -L / 2, L / 2, -0.4, D, -1.2, H);
    meshOf(shell, lambert(C.front.plaster));
    const day = shopfront(L, H, layout, false), night = shopfront(L, H, layout, true);
    const frontMat = new THREE.MeshLambertMaterial({ map: day, side: THREE.DoubleSide });
    const fp = [], f = (s, y) => P(s, D + 0.03, y);
    quad(fp, f(-L / 2, 0), f(L / 2, 0), f(L / 2, H), f(-L / 2, H));
    meshOf(fp, frontMat, [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
    dayNight.push((isNight) => {
      frontMat.map = isNight ? night : day;
      frontMat.emissiveMap = isNight ? night : null;
      frontMat.emissive.set(isNight ? C.frontGlow : '#000000');
      frontMat.needsUpdate = true;
    });
    // first-floor balconies along the whole front: a slab, a top rail and balusters
    const B = C.balcony, slab = [], rail = [];
    box(slab, -L / 2 - 0.3, L / 2 + 0.3, D, D + B, H, H + 0.22);
    box(rail, -L / 2 - 0.3, L / 2 + 0.3, D + B - 0.08, D + B, H + 1.0, H + 1.08);
    for (let s = -L / 2 - 0.2; s <= L / 2 + 0.25; s += 0.45) box(rail, s, s + 0.05, D + B - 0.06, D + B - 0.02, H + 0.22, H + 1.0);
    for (let s = -L / 2 + L / 3; s < L / 2 - 1; s += L / 3) box(slab, s, s + 0.15, D, D + B, H + 0.22, H + 1.08);   // dividing walls
    meshOf(slab, lambert(C.coping)); meshOf(rail, steel);

    // the big red awning over the left glass, with a hanging edge, a side cheek and folding arms
    const aw = [], awEdge = [], s0 = -L / 2 + 0.1, s1 = layout.pillar[0] - 0.05;
    quad(aw, P(s0, D, 3.5), P(s1, D, 3.5), P(s1, D + A, 2.65), P(s0, D + A, 2.65));
    quad(awEdge, P(s0, D + A, 2.65), P(s1, D + A, 2.65), P(s1, D + A, 2.3), P(s0, D + A, 2.3));
    awEdge.push(...P(s0, D, 3.5).toArray(), ...P(s0, D + A, 2.65).toArray(), ...P(s0, D + A, 2.3).toArray());
    meshOf(aw, lambert(C.awning)); meshOf(awEdge, lambert(C.awningEdge));
    for (let s = s0 + 0.2; s <= s1; s += (s1 - s0 - 0.2) / 3) bar(P(s, D, 2.1), P(s, D + A - 0.1, 2.65), 0.06);

    // the green glass canopy on dark steel over the door side
    const c0 = layout.pillar[1] + 0.05, c1 = L / 2 - 0.1;
    const glass = [];
    quad(glass, P(c0, D, 3.5), P(c1, D, 3.5), P(c1, D + K, 3.0), P(c0, D + K, 3.0));
    const gm = meshOf(glass, lambert(C.canopyGlass, { transparent: true, opacity: 0.8, depthWrite: false }));
    gm.renderOrder = 2;
    bar(P(c0, D + K, 3.0), P(c1, D + K, 3.0), 0.14);                                      // front beam
    for (let s = c0; s <= c1 + 0.01; s += (c1 - c0) / 3) {
      bar(P(s, D, 3.5), P(s, D + K, 3.0), 0.1);                                            // rafters
      bar(P(s, D, 2.2), P(s, D + K * 0.7, 3.15), 0.07);                                    // brackets
    }

    // the drum sign, out from the pillar between the awning and the canopy, faces along the street
    const face = lambert('#ffffff', { map: signFace() });
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.35, 16), [lambert(C.sign.band), face, face]);
    const signS = (layout.pillar[0] + layout.pillar[1]) / 2;
    drum.position.copy(P(signS, D + 0.9, 3.0));
    drum.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ux, 0, uz));
    group.add(drum);
    bar(P(signS, D, 3.0), P(signS, D + 0.25, 3.0), 0.1);

    // black wall lanterns with a warm glow at night
    const lanterns = [-L / 2 + 0.4, L / 2 - 0.5].map((s) => P(s, D + 0.2, 2.9));
    for (const v of lanterns) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 0.25), steel); m.position.copy(v); group.add(m); }
    const lg = new THREE.Points(new THREE.BufferGeometry().setFromPoints(lanterns),
      new THREE.PointsMaterial({ map: glow, color: C.lanternGlow, size: 8, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    group.add(lg); nightOnly.push(lg);

    // ---- the terrace under the awning and the canopy ----
    const tables = [], high = [], chairs = [], stools = [], sitting = [];
    const seatAround = (s, t, n, rad, list) => {
      const turn = r() * Math.PI, mid = Pg(s, t);
      for (let k = 0; k < n; k++) {
        const a = turn + (k / n) * Math.PI * 2, v = Pg(s + Math.cos(a) * rad, t + Math.sin(a) * rad);
        const chair = { x: v.x, z: v.z, rot: Math.atan2(v.x - mid.x, v.z - mid.z), c: pick(C.chairs, r()) };
        list.push(chair);
        if (r() < C.busy) sitting.push({ ...chair, c: pick(CONFIG.people, r()), y: list === stools ? 0.85 : 0.55 });
      }
    };
    const table = (s, t, list) => { const v = Pg(s, t); list.push({ x: v.x, z: v.z, s, t }); };
    // two rows under the awning; under the canopy, high tables with stools by the glass and a row
    // of tables in front; an aisle out from the door
    for (const t of [D + 1.2, D + A - 0.9]) for (let s = s0 + 1.1; s < s1 - 0.6; s += 2.3) { table(s, t, tables); seatAround(s, t, t < D + 2 ? 2 : r() < 0.5 ? 3 : 4, 0.95, chairs); }
    for (let s = layout.door[1] + 1.2; s < c1 - 0.6; s += 2.2) { table(s, D + 1.2, high); seatAround(s, D + 1.2, 2, 0.75, stools); }
    for (let s = layout.door[1] + 1.4; s < c1 - 0.6; s += 2.6) { table(s, D + K - 0.9, tables); seatAround(s, D + K - 0.9, r() < 0.5 ? 3 : 4, 0.95, chairs); }

    // small things do not write depth, so the outline pass (it works from depth) does not turn each
    // into a dark scribble; drawn after the terrace. A little larger than life, so they read.
    const small = (color) => new THREE.MeshLambertMaterial({ color, depthWrite: false });
    const wood = small(C.table), white = small('#ffffff'), metal = small(C.steel);
    const on = (geo, mat, items, y, colour) => {
      const m = instanced(geo, mat, items, (it, o) => { o.position.set(it.x, G(it.x, it.z) + 0.36 + (it.y ?? y), it.z); o.rotation.y = it.rot ?? 0; }, colour);
      if (m) { m.traverse((o) => { o.renderOrder = 5; }); group.add(m); detail.push(m); }
    };
    const byColour = (it) => it.c;
    on(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 10), wood, tables, 0.85);
    on(new THREE.CylinderGeometry(0.07, 0.07, 0.85, 4).translate(0, -0.425, 0), wood, tables, 0.85);
    on(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 8), wood, high, 1.15);
    on(new THREE.CylinderGeometry(0.06, 0.06, 1.15, 4).translate(0, -0.575, 0), metal, high, 1.15);
    on(new THREE.BoxGeometry(0.6, 0.1, 0.6), white, chairs, 0.5, byColour);                                  // seats
    on(new THREE.BoxGeometry(0.6, 0.65, 0.1).translate(0, 0.32, 0.27), white, chairs, 0.5, byColour);       // backs, away from the table
    on(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 6), white, stools, 0.8, byColour);
    on(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 4).translate(0, -0.4, 0), metal, stools, 0.8);
    on(new THREE.BoxGeometry(0.6, 1.0, 0.5).translate(0, 0.5, 0.05), white, sitting, 0.55, byColour);       // people sitting

    // motorbikes parked on the sidewalk at the awning's end, nose to the curb
    const bikes = [];
    for (let k = 0; k < 3; k++) { const v = Pg(-L / 2 - 0.6 - k * 1.0, tCurb - 1.3); bikes.push({ x: v.x, z: v.z, rot: Math.atan2(nx, nz), c: pick(C.bikes, r()) }); }
    on(new THREE.BoxGeometry(0.4, 0.55, 1.8).translate(0, 0.45, 0), white, bikes, 0, byColour);
    on(new THREE.BoxGeometry(0.36, 0.15, 0.7).translate(0, 0.8, -0.25), metal, bikes, 0);                    // saddle
    on(new THREE.BoxGeometry(0.7, 0.08, 0.08).translate(0, 1.05, 0.7), metal, bikes, 0);                     // handlebar

    // ---- the grass strip: plane trees with pale trunks, benches between them facing the walk ----
    // none right in front of the café, so the terrace can be seen: a tree at each end of it, then
    // trees every C.treeEvery outwards; benches between them, and three in front of the café
    const planes = [], benches = [], tv = (tCurb + tWalk) / 2, treeS = [], benchS = [-L / 4, 0, L / 4];
    for (let s = L / 2 + 1.5; s < sB - 1.5; s += C.treeEvery) treeS.push(s);
    for (let s = -L / 2 - 1.5; s > sA + 1.5; s -= C.treeEvery) treeS.push(s);
    for (const s of treeS) {
      const v = Pg(s, tv); planes.push({ x: v.x, z: v.z, k: 1.1 + r() * 0.25, c: pick(C.planeLeaves, r()) });
      const m = s + Math.sign(s) * C.treeEvery / 2;
      if (m > sA + 1.5 && m < sB - 1.5) benchS.push(m);
    }
    for (const s of benchS) { const b = Pg(s, tv + 0.3); benches.push({ x: b.x, z: b.z, rot: Math.atan2(-nx, -nz) }); }
    // on the park side of the walk: purple-leaved trees and a few green ones
    const parkTrees = [];
    for (let s = sA + 4 + r() * 4; s < sB - 2; s += C.parkTreeEvery) {
      const v = Pg(s, tPark + 3 + r() * 3); parkTrees.push({ x: v.x, z: v.z, k: 1.1 + r() * 0.35, c: r() < C.purple ? pick(C.purpleLeaves, r()) : pick(C.planeLeaves, r()) });
    }
    const leaf = tint(new THREE.MeshLambertMaterial(), 'leaf'), crownGeo = new THREE.IcosahedronGeometry(1.7, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.4, 5);
    const addTrees = (list, trunkColour) => {
      for (const m of [
        instanced(trunkGeo, lambert(trunkColour), list, (t, o) => { o.position.set(t.x, G(t.x, t.z) + 1.2 * t.k, t.z); o.scale.setScalar(t.k); }),
        instanced(crownGeo, leaf, list, (t, o) => { o.position.set(t.x, G(t.x, t.z) + 3.6 * t.k, t.z); o.scale.set(t.k * 1.15, t.k, t.k * 1.15); o.rotation.y = t.x * 3.1; }, (t) => t.c)
      ]) if (m) group.add(m);
    };
    addTrees(planes, C.planeTrunk); addTrees(parkTrees, C.trunk);
    const benchWood = tint(new THREE.MeshLambertMaterial(), 'bench');
    on(new THREE.BoxGeometry(1.8, 0.1, 0.5), benchWood, benches, 0.45);
    on(new THREE.BoxGeometry(1.8, 0.45, 0.08).translate(0, 0.28, 0.24), benchWood, benches, 0.45);
    on(new THREE.BoxGeometry(0.08, 0.45, 0.5).translate(-0.8, -0.22, 0), metal, benches, 0.45);
    on(new THREE.BoxGeometry(0.08, 0.45, 0.5).translate(0.8, -0.22, 0), metal, benches, 0.45);

    // lamps along the park side of the walk (drawn with the town's lamps, props.js), and people
    // strolling on the walk and on the café's sidewalk
    for (let s = sA + C.lampEvery / 2; s < sB; s += C.lampEvery) { const [x, z] = XZ(s, tPark - 0.4); lamps.push({ x, z, face: [-nx, -nz] }); }
    for (const t of [tWalk + 1.2, tPark - 1.2, tCurb - 0.6]) walks.push([XZ(sA + 1, t), XZ(sB - 1, t)]);

    // a little playhouse on the lawn, painted, with a striped post (as in the corner of the photo)
    const toy = [], toyRoof = [], ts = sB - 7, tt = tPark + 4;
    box(toy, ts, ts + 1.2, tt, tt + 1.0, 0, 1.0);
    const toyMesh = meshOf(toy, lambert(C.toy.house));
    toyMesh.position.y = ground(ts, tt) - floor;
    box(toyRoof, ts - 0.1, ts + 1.3, tt - 0.1, tt + 1.1, 1.0, 1.25);
    meshOf(toyRoof, lambert(C.toy.roof)).position.y = ground(ts, tt) - floor;
    C.toy.stripes.forEach((col, k) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 8), lambert(col));
      m.position.copy(Pg(ts + 2, tt + 0.5, 0.125 + k * 0.25)); group.add(m);
    });

    // the little green lights along the edges of the awning and the canopy
    const bulbs = [];
    const string = (a, b, sag) => {
      const n = Math.max(2, Math.round(a.distanceTo(b) / C.bulbEvery));
      for (let k = 0; k <= n; k++) { const q = k / n; bulbs.push(a.clone().lerp(b, q).add(new THREE.Vector3(0, -Math.abs(Math.sin(q * Math.PI * 3)) * sag, 0))); }
    };
    string(P(s0, D + A + 0.05, 2.3), P(s1, D + A + 0.05, 2.3), 0.25);
    string(P(c0, D + K + 0.1, 2.95), P(c1, D + K + 0.1, 2.95), 0.25);
    const bg = new THREE.BufferGeometry().setFromPoints(bulbs);
    const core = new THREE.Points(bg, new THREE.PointsMaterial({ color: C.bulb, size: 2, sizeAttenuation: false }));
    const halo = new THREE.Points(bg, new THREE.PointsMaterial({ map: glow, color: C.bulbGlow, size: 5, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    group.add(core, halo); detail.push(core); nightOnly.push(halo);
    // warm light spilling from the glass onto the terrace at night
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(L + 2, A + 2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glow, color: C.pool, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    pool.position.copy(P(0, D + A / 2, 0.1)); pool.rotation.y = Math.atan2(nx, nz);
    group.add(pool); nightOnly.push(pool);

    // ---- the waiter: out of the door, along the aisle, to a table, a moment there, back inside ----
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.9, 0.55).translate(0, 0.95, 0), new THREE.MeshLambertMaterial({ color: C.waiter, depthWrite: false }));
    body.renderOrder = 6;
    group.add(body); detail.push(body);
    const all = tables.concat(high);
    const route = (tb) => {
      const side = tb.s > doorS ? -1.0 : 1.0;
      return [[doorS, D - 1.0, 3], [doorS, D + 0.6, 0], [doorS, tb.t, 0], [tb.s + side, tb.t, 2.5], [doorS, tb.t, 0], [doorS, D + 0.6, 0], [doorS, D - 1.0, 0]];
    };
    waiters.push({ body, P: Pg, D, tables: all, r, path: route(pick(all, r())), leg: 0, at: 0, wait: 1, route, visibleZoom: false });
  }

  for (const m of detail) m.visible = false;
  return {
    group, blocked, lamps, walks,
    update(dt) {
      for (const p of parts) p.update(dt);
      for (const w of waiters) {
        if (!w.tables.length) continue;
        if (w.wait > 0) { w.wait -= dt; continue; }
        const [s0, t0] = w.path[w.leg], [s1, t1, pause] = w.path[w.leg + 1];
        const dist = Math.hypot(s1 - s0, t1 - t0) || 0.01;
        w.at = Math.min(1, w.at + (dt * CONFIG.cafe.waiterSpeed) / dist);
        const t = t0 + (t1 - t0) * w.at;
        w.body.position.copy(w.P(s0 + (s1 - s0) * w.at, t));
        w.body.visible = w.visibleZoom && t > w.D - 0.2;                // inside the shop: not seen
        if (w.at >= 1) {
          w.at = 0; w.leg++; w.wait = pause;
          if (w.leg >= w.path.length - 1) { w.leg = 0; w.path = w.route(pick(w.tables, w.r())); }
        }
      }
    },
    setZoom(ppm) {
      for (const p of parts) p.setZoom(ppm);
      const on = ppm >= CONFIG.detail.people;
      for (const m of detail) m.visible = on;
      for (const w of waiters) w.visibleZoom = on;
    },
    setMood(m) {
      for (const p of parts) p.setMood(m);
      const night = m.lamps > 0;
      for (const f of dayNight) f(night);
      for (const o of nightOnly) o.visible = night;
    }
  };
}
