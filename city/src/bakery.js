// A corner bakery with its terrace (after the photo of Υφαντίδης): olive-green framed shop windows
// with the counters and pastries inside, wrapping round the corner; white balconies above; a grey
// awning on the side street with a scooter under it. In front, a terrace on a wooden deck behind
// dark lattice fences with yellow flower boxes on the rail, dark steel posts and beams under a glass
// roof with warm lamps hanging from it, tables with yellow and olive chairs and people sitting; the
// square dark sign with the white dove on a post at the corner (lit at night), a little Greek flag.
// Found by a point: the longest wall near it gets the terrace, the wall round its corner the rest.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, pick } from './random.js';
import { pointInPolygon, distToSegment } from './project.js';
import { instanced } from './props.js';

const PPM = 8;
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

// The shop windows, len metres wide: olive frames, glass, the counters with pastries, a door.
function shopfront(len, night, door) {
  const B = CONFIG.bakery, F = B.front, H = B.height, w = Math.max(1, Math.round(len * PPM)), h = Math.round(H * PPM);
  const c = canvas(w, h), g = c.getContext('2d');
  const rect = (s0, y0, s1, y1, col) => { g.fillStyle = col; g.fillRect(Math.round(s0 * PPM), Math.round((H - y1) * PPM), Math.max(1, Math.round((s1 - s0) * PPM)), Math.max(1, Math.round((y1 - y0) * PPM))); };
  rect(0, 0, len, H, F.plaster);
  rect(0.1, 0, len - 0.1, 3.0, F.frame);                                          // the olive frame all round
  const bays = Math.max(1, Math.round(len / 2.2)), bw = len / bays;
  for (let k = 0; k < bays; k++) {
    const s0 = k * bw + 0.18, s1 = (k + 1) * bw - 0.18, isDoor = door && k === bays - 1;
    rect(s0, isDoor ? 0.05 : 0.35, s1, 2.85, night ? F.lit : F.glass);
    if (!isDoor) {
      rect(s0, 0.35, s1, 1.1, night ? F.counterLit : F.counter);                   // the counter, its glass top
      for (let s = s0 + 0.15; s < s1 - 0.2; s += 0.3) rect(s, 1.1, s + 0.18, 1.25, F.pastries[Math.floor(s * 7) % F.pastries.length]);
      rect(s0, 1.9, s1, 1.97, F.frame);                                            // a shelf at the back
      for (let s = s0 + 0.2; s < s1 - 0.2; s += 0.45) rect(s, 1.97, s + 0.3, 2.2, F.pastries[Math.floor(s * 5 + 2) % F.pastries.length]);
      if (!night) for (let k2 = 0; k2 < (s1 - s0) * PPM; k2 += 6) rect(s0 + k2 / PPM, 2.3 - (k2 % 12) / PPM / 2, s0 + k2 / PPM + 0.06, 2.6 - (k2 % 12) / PPM / 2, F.shine);
    } else rect(s1 - 0.25, 1.1, s1 - 0.18, 1.4, F.handle);
    rect(s0, 2.4, s1, 2.46, F.frame);                                              // transom
  }
  rect(0, 3.0, len, 3.3, F.fascia);
  return pixelTexture(c);
}

// The sign box: dark, a white dove, the name in white below.
function signFace() {
  const S = CONFIG.bakery.sign, c = canvas(24, 28), g = c.getContext('2d');
  g.fillStyle = S.box; g.fillRect(0, 0, 24, 28);
  g.fillStyle = S.edge; g.fillRect(0, 0, 24, 1); g.fillRect(0, 27, 24, 1); g.fillRect(0, 0, 1, 28); g.fillRect(23, 0, 1, 28);
  const dove = ['......ww....', '.....www....', 'ww..wwww....', '.wwwwwwww...', '..wwwwwwwww.', '...wwwwwww..', '....ww......', '...ww.......'];
  g.fillStyle = S.white;
  dove.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'w') g.fillRect(6 + x, 4 + y, 1, 1); }));
  g.fillRect(10, 12, 2, 4);                                                        // the Y stroke behind it
  g.fillRect(4, 19, 16, 2);                                                        // the name
  g.fillRect(6, 23, 12, 1);                                                        // and what it sells
  return pixelTexture(c);
}
function lattice() {
  const c = canvas(16, 16), g = c.getContext('2d');
  g.fillStyle = CONFIG.bakery.steel;
  for (let k = 0; k < 16; k += 4) { g.fillRect(k, 0, 1, 16); g.fillRect(0, k, 16, 1); }
  const t = pixelTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function flag() {
  const c = canvas(9, 6), g = c.getContext('2d');
  for (let y = 0; y < 6; y++) { g.fillStyle = y % 2 ? '#f4f1ea' : '#2f5fb0'; g.fillRect(0, y, 9, 1); }
  g.fillStyle = '#2f5fb0'; g.fillRect(0, 0, 4, 3); g.fillStyle = '#f4f1ea'; g.fillRect(1, 1, 2, 1); g.fillRect(2, 0, 1, 3);
  return pixelTexture(c);
}

export function buildBakery(place, world, terrain) {
  const B = CONFIG.bakery, G = terrain.heightAt, group = new THREE.Group(), r = rng(place.seed * 9241), glow = glowTexture();
  const [px, pz] = place.at;
  const near = world.buildings.filter((b) => b.pts.some(([x, z]) => Math.abs(x - px) < 80 && Math.abs(z - pz) < 80));
  const inBuilding = (x, z) => near.some((b) => pointInPolygon(x, z, b.pts));
  // the longest wall among those nearest the point
  const walls = [];
  for (const b of near) for (let i = 0; i < b.pts.length; i++) {
    const a = b.pts[i], c = b.pts[(i + 1) % b.pts.length];
    walls.push({ d: distToSegment(px, pz, a[0], a[1], c[0], c[1]), len: Math.hypot(c[0] - a[0], c[1] - a[1]), i, b });
  }
  if (!walls.length) return null;
  const dMin = Math.min(...walls.map((w) => w.d));
  if (dMin > 30) return null;
  const main = walls.filter((w) => w.d < dMin + B.wallSlack).sort((p, q) => q.len - p.len)[0];
  const pts = main.b.pts, n = pts.length, at = (k) => pts[((k % n) + n) % n];
  // a wall's frame: from corner K along (ux, uz), outward (nx, nz)
  const frameOf = (K, E) => {
    const len = Math.hypot(E[0] - K[0], E[1] - K[1]), ux = (E[0] - K[0]) / len, uz = (E[1] - K[1]) / len;
    let nx = -uz, nz = ux;
    if (pointInPolygon((K[0] + E[0]) / 2 + nx * 0.5, (K[1] + E[1]) / 2 + nz * 0.5, pts)) { nx = -nx; nz = -nz; }
    return { K, len, ux, uz, nx, nz };
  };
  // the terrace wall runs from the corner the shop wraps round: of its two ends, the one whose other
  // wall is longer, open and about square to it
  const A = at(main.i), Cn = at(main.i + 1);
  const options = [{ K: A, E: Cn, other: frameOf(A, at(main.i - 1)) }, { K: Cn, E: A, other: frameOf(Cn, at(main.i + 2)) }];
  const m0 = frameOf(A, Cn);
  const ok = (o) => Math.abs(o.other.ux * m0.ux + o.other.uz * m0.uz) < 0.5 && !inBuilding(o.K[0] + (o.other.ux + o.other.nx) * 1.5, o.K[1] + (o.other.uz + o.other.nz) * 1.5);
  const pickEnd = options.filter(ok).sort((p, q) => q.other.len - p.other.len)[0] ?? options[0];
  const M = frameOf(pickEnd.K, pickEnd.E), W2 = pickEnd.other, L = M.len, T = B.terrace;
  const XZ = (F, s, t) => [F.K[0] + F.ux * s + F.nx * t, F.K[1] + F.uz * s + F.nz * t];
  let floor = -Infinity;
  for (const s of [0, L / 2, L]) for (const t of [0, T]) { const [x, z] = XZ(M, s, t); floor = Math.max(floor, G(x, z)); }
  floor += 0.36 + B.deck;
  const P = (F, s, t, y = 0) => { const [x, z] = XZ(F, s, t); return new THREE.Vector3(x, floor + y, z); };
  const Pm = (s, t, y) => P(M, s, t, y);
  const blocked = [[XZ(M, -1, -0.5), XZ(M, L + 1, -0.5), XZ(M, L + 1, T + 1), XZ(M, -1, T + 1)]];
  const nightOnly = [], detail = [], dayNight = [];
  const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...extra });
  // thin things (bars, fences, flower boxes) do not write depth, so the outline pass (it works from
  // depth) does not turn them into a dark scribble; drawn after the rest
  const thin = (color, extra = {}) => lambert(color, { depthWrite: false, ...extra });
  const steel = thin(B.steel);
  const meshOf = (pos, material, uv) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); group.add(m); return m;
  };
  const quad = (out, a, b, c, d) => out.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray());
  const box = (out, F, s0, s1, t0, t1, y0, y1) => {
    const p = (s, t, y) => P(F, s, t, y);
    quad(out, p(s0, t0, y1), p(s1, t0, y1), p(s1, t1, y1), p(s0, t1, y1));
    quad(out, p(s0, t1, y0), p(s1, t1, y0), p(s1, t1, y1), p(s0, t1, y1));
    quad(out, p(s1, t0, y0), p(s0, t0, y0), p(s0, t0, y1), p(s1, t0, y1));
    quad(out, p(s0, t0, y0), p(s0, t1, y0), p(s0, t1, y1), p(s0, t0, y1));
    quad(out, p(s1, t1, y0), p(s1, t0, y0), p(s1, t0, y1), p(s1, t1, y1));
    quad(out, p(s0, t0, y0), p(s1, t0, y0), p(s1, t1, y0), p(s0, t1, y0));
  };
  const bar = (a, b, w, mat = steel) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, w, a.distanceTo(b)), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.renderOrder = 4; group.add(m); return m;
  };

  // ---- the shop windows on both walls, the balconies above, the grey awning on the side ----
  const wrap = Math.min(W2.len, B.wrap);
  for (const [F, len, door] of [[M, L, true], [W2, wrap, false]]) {
    const day = shopfront(len, false, door), night = shopfront(len, true, door);
    const mat = new THREE.MeshLambertMaterial({ map: day, side: THREE.DoubleSide });
    const pos = [];
    quad(pos, P(F, 0, 0.04, -B.deck - 1.2), P(F, len, 0.04, -B.deck - 1.2), P(F, len, 0.04, B.height), P(F, 0, 0.04, B.height));
    const v0 = (-B.deck - 1.2) / B.height;
    meshOf(pos, mat, [0, v0, 1, v0, 1, 1, 0, v0, 1, 1, 0, 1]);
    dayNight.push((isNight) => { mat.map = isNight ? night : day; mat.emissiveMap = isNight ? night : null; mat.emissive.set(isNight ? '#ffffff' : '#000000'); mat.needsUpdate = true; });
    const slab = [], rail = [];
    box(slab, F, -0.2, len, 0, B.balcony, B.height + 0.1, B.height + 0.32);
    box(rail, F, -0.2, len, B.balcony - 0.06, B.balcony, B.height + 1.2, B.height + 1.27);
    for (let s = -0.1; s < len; s += 0.4) box(rail, F, s, s + 0.04, B.balcony - 0.05, B.balcony - 0.02, B.height + 0.32, B.height + 1.2);
    meshOf(slab, lambert(B.white)); meshOf(rail, lambert(B.railing));
  }
  const aw = [];
  quad(aw, P(W2, 0.3, 0.05, 3.0), P(W2, wrap, 0.05, 3.0), P(W2, wrap, B.awning, 2.55), P(W2, 0.3, B.awning, 2.55));
  meshOf(aw, lambert(B.awningGrey));
  const cassette = []; box(cassette, W2, 0.3, wrap, 0.02, 0.3, 2.95, 3.2); meshOf(cassette, lambert(B.white));

  // ---- the terrace: deck, posts and beams, glass roof, lattice fences with flower boxes ----
  const deck = [];
  box(deck, M, 0, L, 0, T, -B.deck - 1.0, 0);
  const deckMat = new THREE.MeshLambertMaterial({ map: (() => {
    const c = canvas(8, 8), g = c.getContext('2d');
    g.fillStyle = B.wood; g.fillRect(0, 0, 8, 8); g.fillStyle = B.woodJoint; g.fillRect(0, 3, 8, 1); g.fillRect(0, 7, 8, 1);
    const t = pixelTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(L, T); return t;
  })() });
  const dk = meshOf(deck, deckMat);
  dk.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: deck.length / 3 }, (_, k) => [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]][k % 6]).flat(), 2));
  const RH = B.roofHeight, posts = [];
  for (let s = 0.1; s <= L - 0.1 + 0.01; s += (L - 0.2) / Math.max(1, Math.round(L / B.postEvery))) posts.push(s);
  for (const s of posts) bar(Pm(s, T - 0.1, 0), Pm(s, T - 0.1, RH), 0.14);
  bar(Pm(0.1, T - 0.1, RH), Pm(L - 0.1, T - 0.1, RH), 0.2);                           // the front beam
  for (const s of [0.1, L - 0.1]) bar(Pm(s, 0.05, RH + 0.4), Pm(s, T - 0.1, RH), 0.16);
  for (let s = 1; s < L - 0.5; s += 1.4) bar(Pm(s, 0.05, RH + 0.4), Pm(s, T - 0.1, RH), 0.07);   // rafters
  const roof = [];
  quad(roof, Pm(0.1, 0.05, RH + 0.42), Pm(L - 0.1, 0.05, RH + 0.42), Pm(L - 0.1, T - 0.1, RH + 0.02), Pm(0.1, T - 0.1, RH + 0.02));
  const rm = meshOf(roof, lambert(B.roofGlass, { transparent: true, opacity: B.roofOpacity, depthWrite: false }));   // mostly clear: the tables show from above
  rm.renderOrder = 2;
  // fences along the open sides, with a way in at the front near the far end
  const lat = lattice(), fenceMat = new THREE.MeshLambertMaterial({ map: lat, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, depthWrite: false });
  const gap = [L - 1.9, L - 0.8], sides = [[[0.05, T - 0.1], [gap[0], T - 0.1]], [[gap[1], T - 0.1], [L - 0.05, T - 0.1]], [[0.05, 0.2], [0.05, T - 0.1]], [[L - 0.05, 0.2], [L - 0.05, T - 0.1]]];
  const boxes = [];
  for (const [[s0, t0], [s1, t1]] of sides) {
    const len = Math.hypot(s1 - s0, t1 - t0), pos = [];
    quad(pos, Pm(s0, t0, 0.08), Pm(s1, t1, 0.08), Pm(s1, t1, B.fence), Pm(s0, t0, B.fence));
    meshOf(pos, fenceMat, [0, 0, len, 0, len, B.fence, 0, 0, len, B.fence, 0, B.fence]).renderOrder = 4;
    bar(Pm(s0, t0, B.fence), Pm(s1, t1, B.fence), 0.1);
    bar(Pm(s0, t0, 0.08), Pm(s1, t1, 0.08), 0.08);
    for (let k = 0.6; k < len - 0.4; k += B.flowerEvery) {
      const q = k / len, v = Pm(s0 + (s1 - s0) * q, t0 + (t1 - t0) * q, B.fence + 0.1);
      boxes.push({ x: v.x, z: v.z, y: v.y, rot: s1 !== s0 ? Math.atan2(-M.uz, M.ux) : Math.atan2(-M.nz, M.nx) });   // long side along the fence
    }
  }

  // ---- the sign on its post at the corner, and the flag ----
  const signTex = signFace();
  const signMat = new THREE.MeshLambertMaterial({ map: signTex });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 0.25), signMat);
  const postAt = Pm(-0.15, T + 0.25, 0);
  bar(postAt, postAt.clone().setY(postAt.y + 2.6), 0.14, lambert(B.post));
  sign.position.copy(postAt).setY(postAt.y + 3.3);
  sign.lookAt(sign.position.clone().add(new THREE.Vector3(M.nx - M.ux, 0, M.nz - M.uz)));   // facing the corner of the two streets
  group.add(sign);
  dayNight.push((isNight) => { signMat.emissive.set(isNight ? '#ffffff' : '#000000'); signMat.emissiveMap = isNight ? signTex : null; signMat.needsUpdate = true; });
  const pole = Pm(L * 0.55, T - 0.1, B.fence);
  bar(pole, pole.clone().setY(pole.y + 1.1), 0.04, lambert('#d9d6cf'));
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.5), lambert('#ffffff', { map: flag() }));
  fl.position.copy(pole).add(new THREE.Vector3(M.ux * 0.38, 0.85, M.uz * 0.38));
  fl.lookAt(fl.position.clone().add(new THREE.Vector3(M.nx, 0, M.nz)));
  group.add(fl);

  // ---- lamps hanging under the roof: warm glow and light on the deck at night ----
  const lamps = [];
  for (let s = L / 6; s < L; s += L / 3) for (const t of [T * 0.35, T * 0.75]) lamps.push(Pm(s, t, RH - 0.35));
  for (const v of lamps) { bar(v, v.clone().setY(v.y + 0.55), 0.03); const m = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.25, 8), lambert(B.lampShade)); m.position.copy(v); group.add(m); }
  const lampGlow = new THREE.Points(new THREE.BufferGeometry().setFromPoints(lamps.map((v) => v.clone().setY(v.y - 0.15))),
    new THREE.PointsMaterial({ map: glow, color: B.lampGlow, size: 9, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(L + 2, T + 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glow, color: B.lampGlow, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  pool.position.copy(Pm(L / 2, T / 2, 0.05)); pool.rotation.y = Math.atan2(M.nx, M.nz);
  group.add(lampGlow, pool); nightOnly.push(lampGlow, pool);

  // ---- tables, chairs, people; flower boxes; the scooter ----
  const tables = [], chairs = [], sitting = [];
  const seat = (s, t, k) => {
    const v = Pm(s, t, 0); tables.push({ x: v.x, z: v.z });
    for (let j = 0; j < k; j++) {
      const a = (j / k) * Math.PI * 2 + r() * 0.4, c = Pm(s + Math.cos(a) * 0.75, t + Math.sin(a) * 0.75, 0);
      const ch = { x: c.x, z: c.z, rot: Math.atan2(c.x - v.x, c.z - v.z), c: pick(B.chairs, r()) };
      chairs.push(ch);
      if (r() < B.busy) sitting.push({ ...ch, c: pick(CONFIG.people, r()) });
    }
  };
  for (const t of [1.0, T - 1.15]) for (let s = 1.1; s < L - 0.8; s += 2.1) { if (t > 2 && s > gap[0] - 0.6) continue; seat(s, t, r() < 0.5 ? 2 : 4); }
  const small = (color) => new THREE.MeshLambertMaterial({ color, depthWrite: false });
  const white = small('#ffffff');
  const on = (geo, mat, items, y, colour) => {
    const m = instanced(geo, mat, items, (it, o) => { o.position.set(it.x, (it.y ?? floor) + y, it.z); o.rotation.y = it.rot ?? 0; }, colour);
    if (m) { m.traverse((o) => { o.renderOrder = 5; }); group.add(m); detail.push(m); }
  };
  const byColour = (it) => it.c;
  on(new THREE.BoxGeometry(0.75, 0.06, 0.75), small(B.table), tables, 0.78);
  on(new THREE.CylinderGeometry(0.05, 0.05, 0.78, 4).translate(0, -0.39, 0), small(B.steel), tables, 0.78);
  on(new THREE.BoxGeometry(0.5, 0.08, 0.5), white, chairs, 0.48, byColour);
  on(new THREE.BoxGeometry(0.5, 0.55, 0.08).translate(0, 0.27, 0.23), white, chairs, 0.48, byColour);
  on(new THREE.BoxGeometry(0.6, 1.0, 0.5).translate(0, 0.5, 0.05), white, sitting, 0.5, byColour);
  // flower boxes on the fence rail: yellow boxes, green leaves, yellow flowers
  for (const [geo, col, dy] of [[new THREE.BoxGeometry(0.75, 0.2, 0.22), B.flowerBox, 0], [new THREE.BoxGeometry(0.65, 0.12, 0.16), B.leaves, 0.15], [new THREE.BoxGeometry(0.5, 0.06, 0.1), B.flowers, 0.24]]) {
    const m = instanced(geo, thin(col), boxes, (it, o) => { o.position.set(it.x, it.y + dy, it.z); o.rotation.y = it.rot; });
    if (m) { m.traverse((o) => { o.renderOrder = 5; }); group.add(m); }
  }
  const sc = P(W2, wrap * 0.75, 1.0, -B.deck), scooter = [{ x: sc.x, z: sc.z, y: sc.y, rot: Math.atan2(W2.nx, W2.nz) }];
  on(new THREE.BoxGeometry(0.4, 0.55, 1.6).translate(0, 0.45, 0), small(B.scooter), scooter, 0);
  on(new THREE.BoxGeometry(0.34, 0.14, 0.6).translate(0, 0.78, -0.2), small(B.steel), scooter, 0);

  for (const m of detail) m.visible = false;
  return {
    group, blocked,
    update() {},
    setZoom(ppm) { const vis = ppm >= CONFIG.detail.people; for (const m of detail) m.visible = vis; },
    setMood(m) { const isNight = m.lamps > 0; for (const f of dayNight) f(isNight); for (const o of nightOnly) o.visible = isNight; }
  };
}
