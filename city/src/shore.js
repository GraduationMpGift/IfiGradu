// The lake shore, as it is in Kastoria: where a road runs along the water the shore is a stone quay
// (Μεγ. Αλεξάνδρου); elsewhere reed beds grow out into muddy shallows in patches (Λεωφ. Κύκνων).
// A low bank drops from the land to the water all round. Along the town's shore a paved promenade
// runs through the lakeside lawn, with lamps, benches, trees and people walking.
// Only the shore inside the map (and a little past it) gets this; further out it fades anyway.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, pick } from './random.js';
import { tint } from './tints.js';
import { pointInPolygon, distToSegment } from './project.js';
import { instanced } from './props.js';
import { tileMaterial } from './roads.js';

export function buildShore(world, roads, terrain) {
  const S = CONFIG.shore, G = terrain.heightAt, r = rng(4242), group = new THREE.Group();
  const B = world.bounds, pad = 150;
  const near = (x, z) => x > B.x0 - pad && x < B.x1 + pad && z > B.z0 - pad && z < B.z1 + pad;
  const inMap = (x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
  // the lake is drawn even-odd over all its rings, so water is where an odd number of rings cover
  const inWater = (x, z) => world.water.reduce((n, pts) => n + (pointInPolygon(x, z, pts) ? 1 : 0), 0) % 2 === 1;
  // the same as a quick map in 1 m cells over the map (and the pad round it): where a boat can lie
  const WC = 1, wx0 = B.x0 - pad, wz0 = B.z0 - pad, ww = Math.ceil((B.w + 2 * pad) / WC), wh = Math.ceil((B.d + 2 * pad) / WC);
  const wet = new Uint8Array(ww * wh);
  for (const ring of world.water) {
    const zs = ring.map((p) => p[1]);
    const r0 = Math.max(0, Math.floor((Math.min(...zs) - wz0) / WC)), r1 = Math.min(wh - 1, Math.ceil((Math.max(...zs) - wz0) / WC));
    for (let row = r0; row <= r1; row++) {
      const z = wz0 + (row + 0.5) * WC, xs = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, az] = ring[j], [bx, bz] = ring[i];
        if ((az > z) !== (bz > z)) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((xs[k] - wx0) / WC - 0.5)), c1 = Math.min(ww - 1, Math.floor((xs[k + 1] - wx0) / WC - 0.5));
        for (let c = c0; c <= c1; c++) wet[row * ww + c] ^= 1;
      }
    }
  }
  const isWet = (x, z) => {
    const c = Math.floor((x - wx0) / WC), row = Math.floor((z - wz0) / WC);
    return c >= 0 && row >= 0 && c < ww && row < wh ? wet[row * ww + c] === 1 : inWater(x, z);
  };

  // ---- walk every ring of the lake outline in short steps ----
  // Each stretch is a list of points with the direction along the shore and the side the land is on.
  const stretches = [];
  for (const ring of world.water) {
    if (ring.length < 3) continue;
    // which side of this ring is land: test once, beside its longest edge
    let li = 0, ll = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], l = Math.hypot(bx - ax, bz - az);
      if (l > ll) { ll = l; li = i; }
    }
    const [ax, az] = ring[li], [bx, bz] = ring[(li + 1) % ring.length];
    const ux = (bx - ax) / ll, uz = (bz - az) / ll, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const side = inWater(mx - uz * 1.5, mz + ux * 1.5) ? -1 : 1;     // +1: land on the left (-uz, ux)
    let cur = null, s = 0;
    for (let i = 0; i < ring.length; i++) {
      const [px, pz] = ring[i], [qx, qz] = ring[(i + 1) % ring.length], len = Math.hypot(qx - px, qz - pz);
      if (len < 0.01) continue;
      const tx = (qx - px) / len, tz = (qz - pz) / len;
      for (let t = 0; t < len; t += S.step) {
        const x = px + tx * t, z = pz + tz * t;
        if (!near(x, z)) { cur = null; continue; }
        if (!cur) stretches.push((cur = []));
        cur.push({ x, z, tx, tz, nx: -tz * side, nz: tx * side, s: s + t });
      }
      s += len;
    }
  }

  // buildings in 50 m buckets (by their first corner), for "in a building?" and "near the town?"
  const BC = 50, bgrid = new Map();
  for (const b of world.buildings) {
    const k = Math.floor(b.pts[0][0] / BC) + ',' + Math.floor(b.pts[0][1] / BC);
    if (!bgrid.has(k)) bgrid.set(k, []);
    bgrid.get(k).push(b.pts);
  }
  const anyBuilding = (x, z, d, f) => {
    for (let cx = Math.floor((x - d) / BC); cx <= Math.floor((x + d) / BC); cx++)
      for (let cz = Math.floor((z - d) / BC); cz <= Math.floor((z + d) / BC); cz++)
        for (const pts of bgrid.get(cx + ',' + cz) ?? []) if (f(pts)) return true;
    return false;
  };
  const inBuilding = (x, z) => anyBuilding(x, z, 40, (pts) => pointInPolygon(x, z, pts));
  const nearTown = (x, z) => anyBuilding(x, z, S.promenade.townReach, () => true);
  // piers: the shore next to them is stone (no reeds, lawn or trees on a pier)
  const piers = world.piers.filter((q) => q.area && !q.floating);
  const onPier = (x, z, m) => piers.some((q) => pointInPolygon(x, z, q.pts) || q.pts.some((a, i) => distToSegment(x, z, ...a, ...q.pts[(i + 1) % q.pts.length]) < m));
  for (const st of stretches) for (const p of st) { p.town = inMap(p.x, p.z) && nearTown(p.x, p.z); p.pier = onPier(p.x, p.z, 8); }

  // ---- quay or natural shore ----
  for (const st of stretches) {
    for (const p of st) p.quay = p.pier || [2, 5, 8, 11, S.quayRoad].some((d) => roads.onAnyRoad(p.x + p.nx * d, p.z + p.nz * d, 1));
    // short stretches take the kind round them
    const k = Math.round(S.quayMin / S.step / 2), was = st.map((p) => p.quay);
    st.forEach((p, i) => {
      let q = 0, n = 0;
      for (let j = Math.max(0, i - k); j <= Math.min(st.length - 1, i + k); j++) { q += was[j] ? 1 : 0; n++; }
      p.quay = p.pier || q * 2 > n;
    });
  }
  // reed beds come and go along the natural shore (smooth noise along the shore)
  const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (s) => { const i = Math.floor(s / S.reedPatch), f = s / S.reedPatch - i, e = f * f * (3 - 2 * f); return hash(i) * (1 - e) + hash(i + 1) * e; };

  // ---- the bank: a low wall from the water up to the land, stone at quays, earth elsewhere; a
  // strip of stone paving along the top of the quays ----
  const wall = { quay: [], bank: [] }, coping = [];
  for (const st of stretches) for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1];
    if (Math.hypot(b.x - a.x, b.z - a.z) > S.step * 2) continue;     // a gap between rings or stretches
    const ya = G(a.x, a.z) + 0.03, yb = G(b.x, b.z) + 0.03;
    (a.quay ? wall.quay : wall.bank).push(a.x, 0, a.z, b.x, 0, b.z, b.x, yb, b.z, a.x, 0, a.z, b.x, yb, b.z, a.x, ya, a.z);
    if (a.quay) {
      const w = 1.2, ax = a.x + a.nx * w, az = a.z + a.nz * w, bx = b.x + b.nx * w, bz = b.z + b.nz * w;
      coping.push(a.x, ya + 0.01, a.z, bx, G(bx, bz) + 0.04, bz, b.x, yb + 0.01, b.z, a.x, ya + 0.01, a.z, ax, G(ax, az) + 0.04, az, bx, G(bx, bz) + 0.04, bz);
    }
  }
  const mesh = (P, key, side = THREE.DoubleSide) => {
    if (!P.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, tint(new THREE.MeshLambertMaterial({ side }), key)));
  };
  mesh(wall.quay, 'quay'); mesh(wall.bank, 'bank'); mesh(coping, 'quay');

  // ---- reeds: a bed of reeds standing in the water along the shore, wider and narrower, with a
  // ragged top; single tall clumps along its outer edge; and the lines along which they grow (the
  // water shader makes the shallows there muddy) ----
  const runs = [], reedLines = [];
  for (const st of stretches) {
    let run = null;
    for (const p of st) {
      if (p.quay || noise(p.s) >= S.reedCover || !inMap(p.x, p.z)) { run = null; continue; }
      if (!run) runs.push((run = []));
      run.push(p);
    }
  }
  const wide = (s) => noise(s * 2.3 + 1000);                         // a second, shorter noise for the width
  const bed = [], bedColour = [], tufts = [], c = new THREE.Color();
  for (const run of runs) {
    if (run.length < 3) continue;
    reedLines.push(run.map((p) => [p.x, p.z]));
    const n = run.length;
    const edge = run.map((p, i) => {
      const taper = Math.min(1, i / 3, (n - 1 - i) / 3);
      const d = 0.2 + taper * (S.reedDepth[0] + (S.reedDepth[1] - S.reedDepth[0]) * wide(p.s));
      return {
        ix: p.x - p.nx * 0.2, iz: p.z - p.nz * 0.2, ox: p.x - p.nx * d, oz: p.z - p.nz * d,
        hi: 0.05 + taper * (1.5 + r() * 0.5), ho: 0.05 + taper * (1.4 + r() * 0.6)
      };
    });
    for (let i = 0; i < n - 1; i++) {
      const a = edge[i], b = edge[i + 1];
      bed.push(a.ix, a.hi, a.iz, a.ox, a.ho, a.oz, b.ix, b.hi, b.iz, b.ix, b.hi, b.iz, a.ox, a.ho, a.oz, b.ox, b.ho, b.oz,    // top
        a.ox, 0.05, a.oz, b.ox, 0.05, b.oz, b.ox, b.ho, b.oz, a.ox, 0.05, a.oz, b.ox, b.ho, b.oz, a.ox, a.ho, a.oz);           // the side facing the lake
      c.set(r() < 0.12 ? pick(S.reedStraw, r()) : pick(S.reeds, r()));
      for (let k = 0; k < 12; k++) bedColour.push(c.r, c.g, c.b);
      // taller clumps scattered over the bed, so its top is ragged
      const area = Math.hypot(a.ox - a.ix, a.oz - a.iz) * S.step;
      for (let k = r() * S.tuftArea; k < area; k += S.tuftArea) {
        const t = r(), u = r();
        const x = a.ix + (a.ox - a.ix) * t + (b.ix - a.ix) * u, z = a.iz + (a.oz - a.iz) * t + (b.iz - a.iz) * u;
        tufts.push({ x, z, y: a.hi + (a.ho - a.hi) * t - 0.3, h: 0.4 + r() * 0.6, w: 0.6 + r() * 0.4, c: r() < 0.15 ? pick(S.reedStraw, r()) : pick(S.reeds, r()) });
      }
    }
  }
  if (bed.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bed, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(bedColour, 3));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, tint(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'leaf')));
  }
  const reedMesh = instanced(new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0), tint(new THREE.MeshLambertMaterial(), 'leaf'), tufts,
    (t, o) => { o.position.set(t.x, t.y, t.z); o.scale.set(t.w, t.h + 0.3, t.w); o.rotation.y = t.x * 5.3; }, (t) => t.c);
  if (reedMesh) group.add(reedMesh);
  const reeds = runs.flat();

  // ---- the promenade: a paved walk along the town's shore, through the lawn (at quays right along
  // the water), with lamps, benches and people walking ----
  const PR = S.promenade, half = PR.width / 2;
  const lots = world.parking.map((pts) => ({ pts, x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), z0: Math.min(...pts.map((p) => p[1])), z1: Math.max(...pts.map((p) => p[1])) }));
  const inLot = (x, z) => lots.some((l) => x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1 && pointInPolygon(x, z, l.pts));
  const clear = (x, z) => inMap(x, z) && !roads.onAnyRoad(x, z, 0.8) && !inBuilding(x, z) && !inLot(x, z);
  const walkPts = [], paving = [], lamps = [], benches = [], walks = [];
  for (const st of stretches) {
    // how far in from the water the walk runs at each point: as wished, or closer where the lawn is narrow
    const offs = st.map((p) => {
      if (!p.town || p.pier) return null;
      for (let o = p.quay ? PR.quayOffset : PR.offset; o >= PR.quayOffset; o -= 1.5) {
        if ([o - half, o, o + half].every((d) => clear(p.x + p.nx * d, p.z + p.nz * d))) return o;
      }
      return null;
    });
    // smooth the offsets, then the points, so the walk curves gently
    const K = 6, sm = offs.map((o, i) => {
      if (o === null) return null;
      let s = 0, n = 0;
      for (let j = Math.max(0, i - K); j <= Math.min(st.length - 1, i + K); j++) if (offs[j] !== null) { s += offs[j]; n++; }
      return s / n;
    });
    let run = [];
    const finish = () => { if (run.length * S.step >= PR.minLength) walkPts.push(run); run = []; };
    st.forEach((p, i) => {
      const o = sm[i];
      if (o === null || !clear(p.x + p.nx * o, p.z + p.nz * o)) { finish(); return; }
      if (run.length && Math.hypot(p.x - run[run.length - 1].p.x, p.z - run[run.length - 1].p.z) > S.step * 2) finish();
      p.walk = o;
      run.push({ p, x: p.x + p.nx * o, z: p.z + p.nz * o });
    });
    finish();
  }
  for (const run of walkPts) {
    // gentle curves: average each point with its neighbours
    const pts = run.map((q, i) => {
      let x = 0, z = 0, n = 0;
      for (let j = Math.max(0, i - 5); j <= Math.min(run.length - 1, i + 5); j++) { x += run[j].x; z += run[j].z; n++; }
      return { x: x / n, z: z / n, nx: q.p.nx, nz: q.p.nz };
    });
    const side = (q, d) => [q.x + q.nx * d, q.z + q.nz * d];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      for (const [p0, p1, p2] of [[side(a, -half), side(b, -half), side(b, half)], [side(a, -half), side(b, half), side(a, half)]]) {
        const up = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
        for (const [x, z] of up >= 0 ? [p0, p1, p2] : [p0, p2, p1]) paving.push(x, G(x, z) + 0.36, z);
      }
    }
    // lamps on the lake side of the walk, benches between them looking at the lake
    let s = 0, nextLamp = PR.lampEvery / 2, nextBench = PR.benchEvery;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      s += Math.hypot(b.x - a.x, b.z - a.z);
      if (s >= nextLamp) {
        const [x, z] = side(b, -half - 0.5);
        lamps.push({ x, z, face: [b.nx, b.nz] });
        nextLamp += PR.lampEvery;
      }
      if (s >= nextBench) {
        const [x, z] = side(b, -half - 0.6);
        benches.push({ x, z, rot: Math.atan2(b.nx, b.nz) });
        nextBench += PR.benchEvery;
      }
    }
    for (const lane of [-0.9, 0.9]) walks.push(pts.map((q) => side(q, lane)));
  }
  if (paving.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(paving, 3));
    const nrm = new Float32Array(paving.length);
    for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    group.add(new THREE.Mesh(g, tileMaterial('foot', 'footGrout')));
  }
  const wood = tint(new THREE.MeshLambertMaterial(), 'bench');
  const seat = instanced(new THREE.BoxGeometry(1.7, 0.12, 0.5).translate(0, 0.45, 0), wood, benches,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 0.36, t.z); o.rotation.y = t.rot; });
  const back = instanced(new THREE.BoxGeometry(1.7, 0.45, 0.1).translate(0, 0.75, 0.25), wood, benches,
    (t, o) => { o.position.set(t.x, G(t.x, t.z) + 0.36, t.z); o.rotation.y = t.rot; });
  const furniture = [seat, back].filter(Boolean);
  for (const m of furniture) group.add(m);

  // ---- trees on the lakeside lawn: a row along the water (beside the walk, where there is one),
  // and a few further back ----
  const trees = [];
  // never on a pier
  const plant = (x, z, s) => { if (!onPier(x, z, 4)) trees.push({ x, z, s }); };
  for (const st of stretches) {
    let next = r() * S.treeEvery;
    for (const p of st) {
      if (p.s < next) continue;
      next = p.s + S.treeEvery * (0.75 + r() * 0.5);
      if (!inMap(p.x, p.z) || p.pier) continue;
      const d = p.walk !== undefined ? p.walk + half + 2.2 + r() * 2 : S.treeInland[0] + r() * (S.treeInland[1] - S.treeInland[0]);
      plant(p.x + p.nx * d, p.z + p.nz * d, 0.9 + r() * 0.4);
      if (p.walk !== undefined && p.walk - half > 5 && r() < 0.4) {   // between the walk and the water
        const e = (p.walk - half) / 2;
        plant(p.x + p.nx * e + p.tx * 5, p.z + p.nz * e + p.tz * 5, 0.85 + r() * 0.4);
      }
      if (r() < S.lawnTrees) { const e = d + 8 + r() * 14; plant(p.x + p.nx * e + p.tx * 4, p.z + p.nz * e + p.tz * 4, 0.9 + r() * 0.45); }
    }
  }

  // ---- piers: concrete platforms a little above the water (floating ones low, in wood), and the
  // tour boat moored along the big ones ----
  const deck = [], pontoon = [], boats = [];
  const slab = (out, pts, top) => {
    const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [a, b, c] of tris) {
      const A = pts[a], Bp = pts[b], C = pts[c], up = (Bp[1] - A[1]) * (C[0] - A[0]) - (Bp[0] - A[0]) * (C[1] - A[1]);
      for (const q of up >= 0 ? [A, Bp, C] : [A, C, Bp]) out.push(q[0], top, q[1]);
    }
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      out.push(ax, 0, az, bx, 0, bz, bx, top, bz, ax, 0, az, bx, top, bz, ax, top, az);
    }
  };
  for (const q of world.piers) {
    let pts = q.pts;
    if (!q.area) {                                       // a pier mapped as a line: a strip as wide as its width
      const h = q.width / 2, L = [], R = [];
      pts.forEach(([x, z], i) => {
        const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1;
        L.push([x - ((bz - az) / l) * h, z + ((bx - ax) / l) * h]); R.unshift([x + ((bz - az) / l) * h, z - ((bx - ax) / l) * h]);
      });
      pts = L.concat(R);
    }
    if (pts.length < 3) continue;
    slab(q.floating ? pontoon : deck, pts, q.floating ? 0.35 : CONFIG.terrain.bank + 0.3);
    // the boat lies along the pier's longest side, on the water side
    let best = 0, bi = 0;
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; bi = i; } });
    const [ax, az] = pts[bi], [bx, bz] = pts[(bi + 1) % pts.length], ux = (bx - ax) / best, uz = (bz - az) / best;
    const big = !q.floating && best > 40;
    const w = big ? 5 : 1.8, len = big ? 22 : 5;
    for (const sgn of [1, -1]) {
      const mx = (ax + bx) / 2 - uz * sgn * (w / 2 + 0.6), mz = (az + bz) / 2 + ux * sgn * (w / 2 + 0.6);
      if (!isWet(mx, mz) || !isWet(mx + ux * len / 2, mz + uz * len / 2) || !isWet(mx - ux * len / 2, mz - uz * len / 2)) continue;
      if (big || q.floating) boats.push({ x: mx, z: mz, rot: Math.atan2(-uz, ux), big });
      break;
    }
  }
  mesh(deck, 'quay'); mesh(pontoon, 'bench');
  const hull = instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), tint(new THREE.MeshLambertMaterial(), 'boat'), boats,
    (b, o) => { o.position.set(b.x, 0, b.z); o.rotation.y = b.rot; o.scale.set(b.big ? 22 : 5, b.big ? 1.4 : 0.6, b.big ? 5 : 1.8); });
  const bigBoats = boats.filter((b) => b.big);
  const cabin = instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), tint(new THREE.MeshLambertMaterial(), 'boatCabin'), bigBoats,
    (b, o) => { o.position.set(b.x, 1.4, b.z); o.rotation.y = b.rot; o.scale.set(12, 2.1, 4.2); });
  const roof = instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), tint(new THREE.MeshLambertMaterial(), 'boat'), bigBoats,
    (b, o) => { o.position.set(b.x, 3.5, b.z); o.rotation.y = b.rot; o.scale.set(14, 0.2, 4.8); });
  for (const m of [hull, cabin, roof]) if (m) group.add(m);

  return {
    group, trees, reedLines, lamps, walks, isWet,
    counts: { reeds: reeds.length, quay: stretches.flat().filter((p) => p.quay).length * S.step, promenade: walkPts.reduce((n, w) => n + w.length, 0) * S.step },
    setZoom(ppm) {
      if (reedMesh) reedMesh.visible = ppm >= CONFIG.detail.reeds;
      for (const m of furniture) m.visible = ppm >= CONFIG.detail.cars;
    }
  };
}
