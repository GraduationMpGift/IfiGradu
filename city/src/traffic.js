// Light traffic: cars driving along the streets in the right-hand lane, going on at each junction
// into a connected street (rather straight on than round a corner), turning round at dead ends.
// Busier streets get more cars. At night they have their lights on: two headlights and red tail
// lights, and a pool of light on the road ahead that travels with them. Far out, when the cars are
// too small to draw, their lights still move through the town.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, pick } from './random.js';

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildTraffic(world, terrain) {
  const T = CONFIG.traffic, G = terrain.heightAt, r = rng(777), group = new THREE.Group();
  const roads = world.roads.filter((rd) => rd.car && !rd.aisle && T.weight[rd.kind] && rd.pts.length > 1).map((rd) => {
    const cum = [0];
    for (let i = 1; i < rd.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(rd.pts[i][0] - rd.pts[i - 1][0], rd.pts[i][1] - rd.pts[i - 1][1]));
    return { pts: rd.pts, cum, len: cum[cum.length - 1], lane: Math.min(rd.width / 4, T.laneMax), w: T.weight[rd.kind] };
  }).filter((rd) => rd.len > 5);
  if (!roads.length) return { group, update() {}, setZoom() {}, setMood() {} };

  // the streets meeting at each end, found by the end points (on a 2 m grid)
  const key = ([x, z]) => Math.round(x / 2) + ',' + Math.round(z / 2);
  const ends = new Map();
  const add = (k, v) => { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(v); };
  for (const rd of roads) { add(key(rd.pts[0]), { rd, fwd: true }); add(key(rd.pts[rd.pts.length - 1]), { rd, fwd: false }); }

  // position along a street: s metres from the start in its own direction (fwd) or the other way
  const at = (rd, s, fwd) => {
    const d = fwd ? s : rd.len - s, cum = rd.cum;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const q = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), [ax, az] = rd.pts[i - 1], [bx, bz] = rd.pts[i];
    const len = Math.hypot(bx - ax, bz - az) || 1, sgn = fwd ? 1 : -1;
    const ux = ((bx - ax) / len) * sgn, uz = ((bz - az) / len) * sgn;
    return { x: ax + (bx - ax) * q - uz * rd.lane, z: az + (bz - az) * q + ux * rd.lane, ux, uz };   // keep right
  };
  const total = roads.reduce((n, rd) => n + rd.len * rd.w, 0);
  const randomRoad = () => { let s = r() * total; for (const rd of roads) { s -= rd.len * rd.w; if (s <= 0) return rd; } return roads[0]; };
  // at the end of a street: on into another one meeting there, the straightest most likely
  const next = (car) => {
    const end = car.fwd ? car.rd.pts[car.rd.pts.length - 1] : car.rd.pts[0], here = at(car.rd, car.rd.len - 0.01, car.fwd);
    const options = (ends.get(key(end)) ?? []).filter((o) => o.rd !== car.rd).map((o) => {
      const a = at(o.rd, 0.5, o.fwd);
      return { ...o, score: 0.3 + Math.max(0, a.ux * here.ux + a.uz * here.uz) };
    });
    if (!options.length) { car.fwd = !car.fwd; car.s = 0; return; }   // a dead end: turn round
    let s = r() * options.reduce((n, o) => n + o.score, 0);
    const o = options.find((x) => (s -= x.score) <= 0) ?? options[0];
    car.rd = o.rd; car.fwd = o.fwd; car.s = 0;
  };
  const cars = Array.from({ length: T.cars }, () => {
    const rd = randomRoad();
    return { rd, fwd: r() < 0.5, s: r() * rd.len, v: T.speed[0] + r() * (T.speed[1] - T.speed[0]), c: pick(CONFIG.cars, r()) };
  });

  // ---- the cars: body and cabin, as the parked ones (props.js) ----
  const n = cars.length, tmp = new THREE.Object3D(), col = new THREE.Color();
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.8, 4.2), new THREE.MeshLambertMaterial({ color: '#ffffff' }), n);
  const cabin = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.6, 2.2).translate(0, 0.7, -0.2), new THREE.MeshLambertMaterial({ color: T.cabin }), n);
  cars.forEach((c, i) => body.setColorAt(i, col.set(c.c)));
  // ---- their lights: headlights, tail lights (points), and the light on the road ahead ----
  const lights = (count) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); return g; };
  const headGeo = lights(n * 2), tailGeo = lights(n * 2), glow = glowTexture();
  const heads = new THREE.Points(headGeo, new THREE.PointsMaterial({ map: glow, color: T.headlight, size: T.headSize, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const tails = new THREE.Points(tailGeo, new THREE.PointsMaterial({ map: glow, color: T.taillight, size: T.tailSize, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(T.beam[0], T.beam[1]).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glow, color: T.headlight, transparent: true, opacity: T.beamOpacity, depthWrite: false, blending: THREE.AdditiveBlending }), n);
  for (const m of [body, cabin, beam]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; }
  heads.frustumCulled = tails.frustumCulled = false;
  group.add(body, cabin, beam, heads, tails);

  const place = () => {
    const hp = headGeo.attributes.position.array, tp = tailGeo.attributes.position.array;
    cars.forEach((c, i) => {
      const p = at(c.rd, c.s, c.fwd), y = G(p.x, p.z) + 0.37, rot = Math.atan2(p.ux, p.uz);
      tmp.position.set(p.x, y + 0.55, p.z); tmp.rotation.set(0, rot, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix();
      body.setMatrixAt(i, tmp.matrix); cabin.setMatrixAt(i, tmp.matrix);
      const rx = -p.uz, rz = p.ux;                                        // to the car's right
      for (const [k, side] of [[0, -1], [1, 1]]) {
        hp.set([p.x + p.ux * 2.15 + rx * 0.6 * side, y + 0.6, p.z + p.uz * 2.15 + rz * 0.6 * side], (i * 2 + k) * 3);
        tp.set([p.x - p.ux * 2.15 + rx * 0.6 * side, y + 0.65, p.z - p.uz * 2.15 + rz * 0.6 * side], (i * 2 + k) * 3);
      }
      const ahead = T.beam[1] / 2 + 1.5, bx = p.x + p.ux * ahead, bz = p.z + p.uz * ahead;
      tmp.position.set(bx, G(bx, bz) + 0.47, bz); tmp.updateMatrix();
      beam.setMatrixAt(i, tmp.matrix);
    });
    for (const m of [body, cabin, beam]) m.instanceMatrix.needsUpdate = true;
    headGeo.attributes.position.needsUpdate = tailGeo.attributes.position.needsUpdate = true;
  };
  place();

  let night = true, close = false, pools = false;
  const show = () => {
    body.visible = cabin.visible = close;
    heads.visible = tails.visible = night;
    beam.visible = night && pools;
  };
  return {
    group,
    update(dt) {
      for (const c of cars) { c.s += c.v * dt; while (c.s >= c.rd.len) { c.s -= c.rd.len; const left = c.s; next(c); c.s = Math.min(left, c.rd.len); } }
      place();
    },
    setZoom(ppm) { close = ppm >= CONFIG.detail.cars; pools = ppm >= CONFIG.detail.lampPools; show(); },
    setMood(m) { night = m.lamps > 0; show(); }
  };
}
