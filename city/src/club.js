// A little night club on the ground floor of a block, found by a point (the nearest wall): a black
// frontage with a door and a lit sign, strips of neon chasing through red, green and blue, light
// beams on the roof sweeping up and down while they change colour, a pool of coloured light on the
// pavement, and a queue behind a velvet rope with a bouncer at the door. Every few seconds the
// first in line goes in and someone new walks up to the end. By day it is closed: no queue, no
// beams, the neon off.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, pick } from './random.js';
import { pointInPolygon, distToSegment } from './project.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texture(c, pixel = true) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (pixel) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; }
  return t;
}

export function buildClub(place, world, terrain) {
  const C = CONFIG.club, G = terrain.heightAt, group = new THREE.Group(), r = rng(place.seed * 6311);
  const [px, pz] = place.at;
  // the longest wall among those nearest the point (a point at a corner touches several short ones)
  const walls = [];
  for (const b of world.buildings) for (let i = 0; i < b.pts.length; i++) {
    const a = b.pts[i], c = b.pts[(i + 1) % b.pts.length];
    walls.push({ d: distToSegment(px, pz, a[0], a[1], c[0], c[1]), len: Math.hypot(c[0] - a[0], c[1] - a[1]), a, c, b });
  }
  const dMin = Math.min(...walls.map((w) => w.d));
  if (!(dMin < 30)) return null;
  const best = walls.filter((w) => w.d < dMin + C.wallSlack).sort((p, q) => q.len - p.len)[0];
  const [ax, az] = best.a, [cx, cz] = best.c, len = Math.hypot(cx - ax, cz - az), b = best.b;
  const ux = (cx - ax) / len, uz = (cz - az) / len;
  let nx = -uz, nz = ux;
  if (pointInPolygon((ax + cx) / 2 + nx, (az + cz) / 2 + nz, b.pts)) { nx = -nx; nz = -nz; }
  const Wf = Math.min(C.width, len - 0.4);
  const mid = Math.max(Wf / 2 + 0.2, Math.min(len - Wf / 2 - 0.2, (px - ax) * ux + (pz - az) * uz));   // the frontage's middle (the door)
  // s along the wall from a, t out from it, y above the ground there
  const P = (s, t, y = 0) => { const x = ax + ux * s + nx * t, z = az + uz * s + nz * t; return new THREE.Vector3(x, G(x, z) + y, z); };
  const roof = Math.min(...b.pts.map(([x, z]) => G(x, z))) - 0.3 + b.h;    // as buildings.js puts it
  const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...extra });
  const neon = [];                                         // materials that cycle colour: { mat, phase }
  const nightOnly = [], detail = [];

  // ---- the frontage: a black picture with the door, steps and two posters ----
  const fc = canvas(Math.round(Wf * 8), Math.round(C.height * 8)), g = fc.getContext('2d');
  const R = (s0, y0, s1, y1, col) => { g.fillStyle = col; g.fillRect(Math.round(s0 * 8), Math.round((C.height - y1) * 8), Math.round((s1 - s0) * 8), Math.round((y1 - y0) * 8)); };
  R(0, 0, Wf, C.height, C.facade);
  R(Wf / 2 - 0.8, 0, Wf / 2 + 0.8, 2.6, C.doorFrame); R(Wf / 2 - 0.65, 0, Wf / 2 + 0.65, 2.45, C.door);
  for (const s of [0.7, Wf - 1.9]) { R(s, 0.9, s + 1.2, 2.5, C.posterFrame); R(s + 0.1, 1.0, s + 1.1, 2.4, pick(C.posters, r())); R(s + 0.2, 1.8, s + 1.0, 2.1, pick(C.posters, r())); }
  const front = new THREE.Mesh(new THREE.PlaneGeometry(Wf, C.height + 0.6), new THREE.MeshLambertMaterial({ map: texture(fc) }));
  front.geometry.translate(0, (C.height - 0.6) / 2, 0);
  front.position.copy(P(mid, 0.06));
  front.lookAt(front.position.clone().add(new THREE.Vector3(nx, 0, nz)));
  group.add(front);
  // the door glows at night, in the club's colour
  const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.45).translate(0, 1.225, 0), basic('#ffffff', { transparent: true, opacity: 0.85 }));
  doorGlow.position.copy(P(mid, 0.08)); doorGlow.lookAt(doorGlow.position.clone().add(new THREE.Vector3(nx, 0, nz)));
  group.add(doorGlow); nightOnly.push(doorGlow); neon.push({ mat: doorGlow.material, phase: 0.5 });

  // ---- the sign over the door: the name, lit in the cycling colour ----
  const sc = canvas(64, 16), sg = sc.getContext('2d');
  sg.fillStyle = '#000000'; sg.fillRect(0, 0, 64, 16);
  sg.fillStyle = '#ffffff'; sg.font = 'bold 13px monospace'; sg.textAlign = 'center'; sg.textBaseline = 'middle';
  sg.fillText(C.name, 32, 9);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 0.15), basic('#ffffff', { map: texture(sc, false) }));
  sign.position.copy(P(mid, 0.2, C.height + 0.15)); sign.lookAt(sign.position.clone().add(new THREE.Vector3(nx, 0, nz)));
  group.add(sign); neon.push({ mat: sign.material, phase: 0 });

  // ---- neon strips round the frontage, in short pieces that chase through the colours ----
  const strip = (a, b, phase) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, a.distanceTo(b)), basic('#ffffff'));
    m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b);
    group.add(m); neon.push({ mat: m.material, phase });
  };
  const n = C.neonPieces;
  for (let k = 0; k < n; k++) strip(P(mid - Wf / 2 + (Wf * k) / n, 0.12, C.height), P(mid - Wf / 2 + (Wf * (k + 1)) / n, 0.12, C.height), k / n);
  for (const s of [mid - Wf / 2, mid + Wf / 2]) strip(P(s, 0.12, 0.1), P(s, 0.12, C.height), 0.25);

  // ---- light beams on the roof, tilting up and down and sweeping, changing colour ----
  // each beam bright at the lamp, fading out along its length
  const fc2 = canvas(4, 64), fg = fc2.getContext('2d'), fade = fg.createLinearGradient(0, 64, 0, 0);
  fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(1, 'rgba(255,255,255,0)'); fg.fillStyle = fade; fg.fillRect(0, 0, 4, 64);
  const fadeTex = texture(fc2, false);
  const beams = [];
  for (let k = 0; k < C.beams; k++) {
    const s = mid + (k - (C.beams - 1) / 2) * C.beamGap, origin = P(s, -0.6);
    origin.y = roof + 0.4;
    const pivot = new THREE.Object3D(); pivot.position.copy(origin);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(C.beamSpread, 0.15, C.beamLength, 12, 1, true).translate(0, C.beamLength / 2, 0),
      basic('#ffffff', { map: fadeTex, transparent: true, opacity: C.beamOpacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    pivot.add(cone);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), basic('#26272b'));
    lamp.position.copy(origin);
    group.add(pivot, lamp); nightOnly.push(pivot);
    beams.push({ pivot, mat: cone.material, phase: k / C.beams, sweep: (k % 2 ? 1 : -1) });
    neon.push({ mat: cone.material, phase: k / C.beams });
  }
  // a pool of the colour on the pavement in front
  const pc = canvas(64, 64), pg = pc.getContext('2d'), grad = pg.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); pg.fillStyle = grad; pg.fillRect(0, 0, 64, 64);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(Wf + 3, 6).rotateX(-Math.PI / 2), basic('#ffffff', { map: texture(pc, false), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
  pool.position.copy(P(mid, 2.2, 0.45)); pool.rotation.y = Math.atan2(nx, nz);
  group.add(pool); nightOnly.push(pool); neon.push({ mat: pool.material, phase: 0.75 });

  // ---- the queue: a velvet rope on brass posts along the wall, a bouncer by the door ----
  const dir = mid < len / 2 ? 1 : -1;                     // the queue runs along the longer part of the wall
  const slot = (k) => P(mid + dir * (1.4 + k * C.queueGap), C.queueOut);
  const posts = [];
  for (let k = 0; k <= Math.ceil(C.queue / 2); k++) posts.push(P(mid + dir * (1.0 + k * 2 * C.queueGap), C.queueOut + 0.7));
  const brass = new THREE.MeshLambertMaterial({ color: C.post }), rope = new THREE.MeshLambertMaterial({ color: C.rope });
  for (const v of posts) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 6).translate(0, 0.475, 0), brass); m.position.copy(v); group.add(m); nightOnly.push(m); }
  for (let k = 0; k < posts.length - 1; k++) {
    const a = posts[k].clone().setY(posts[k].y + 0.8), c = posts[k + 1].clone().setY(posts[k + 1].y + 0.8);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, a.distanceTo(c)), rope);
    m.position.copy(a).add(c).multiplyScalar(0.5); m.position.y -= 0.12; m.lookAt(c.clone().setY(m.position.y)); group.add(m); nightOnly.push(m);
  }
  const bouncer = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.0, 0.6).translate(0, 1.0, 0), new THREE.MeshLambertMaterial({ color: C.bouncer }));
  bouncer.position.copy(P(mid - dir * 1.1, 0.7)); bouncer.rotation.y = Math.atan2(nx, nz);
  group.add(bouncer); nightOnly.push(bouncer); detail.push(bouncer);
  // the people in line: when the first goes in, the rest step up and someone new walks up
  const people = Array.from({ length: C.queue }, (_, k) => { const v = slot(k); return { x: v.x, z: v.z, tx: v.x, tz: v.z, inside: false, c: pick(CONFIG.people, r()) }; });
  let line = people.slice(), admit = C.admitEvery[0];
  const spawn = () => P(mid + dir * (1.4 + C.queue * C.queueGap + 6), C.queueOut + 3);
  const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.7, 0.5).translate(0, 0.85 + 0.12, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), people.length);
  const col = new THREE.Color(), tmp = new THREE.Object3D();
  people.forEach((p, i) => crowd.setColorAt(i, col.set(p.c)));
  crowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage); crowd.frustumCulled = false;
  group.add(crowd); nightOnly.push(crowd); detail.push(crowd);
  const moveQueue = (dt) => {
    admit -= dt;
    if (admit <= 0 && line.length) {
      const p = line.shift(), door = P(mid, -0.8);
      p.inside = true; p.tx = door.x; p.tz = door.z;
      line.forEach((q, k) => { const v = slot(k); q.tx = v.x; q.tz = v.z; });
      admit = C.admitEvery[0] + r() * (C.admitEvery[1] - C.admitEvery[0]);
    }
    people.forEach((p, i) => {
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), step = C.walkSpeed * dt;
      if (d > step) { p.x += (dx / d) * step; p.z += (dz / d) * step; }
      else {
        p.x = p.tx; p.z = p.tz;
        if (p.inside) {                                   // gone in: someone new comes along
          const s = spawn(), v = slot(line.length);
          p.inside = false; p.x = s.x; p.z = s.z; p.tx = v.x; p.tz = v.z; line.push(p);
        }
      }
      tmp.position.set(p.x, G(p.x, p.z) + 0.25, p.z); tmp.rotation.set(0, 0, 0); tmp.updateMatrix();
      crowd.setMatrixAt(i, tmp.matrix);
    });
    crowd.instanceMatrix.needsUpdate = true;
  };
  moveQueue(0);

  let night = true, zoomOn = false, time = 0;
  const show = () => {
    for (const o of nightOnly) o.visible = night;
    for (const o of detail) o.visible = night && zoomOn;
    if (!night) for (const { mat } of neon) mat.color.set(C.neonOff);
  };
  return {
    group,
    update(dt) {
      if (!night) return;
      time += dt;
      for (const { mat, phase } of neon) mat.color.setHSL((time * C.hueSpeed + phase) % 1, 1, 0.55);
      for (const bm of beams) {
        const up = 0.5 + 0.5 * Math.sin(time * C.beamSpeed + bm.phase * Math.PI * 2);           // up and down
        const tilt = THREE.MathUtils.degToRad(C.tilt[0] + (C.tilt[1] - C.tilt[0]) * up);
        const yaw = Math.sin(time * C.sweepSpeed + bm.phase * 5) * C.sweep * bm.sweep;
        const hx = nx * Math.cos(yaw) + ux * Math.sin(yaw), hz = nz * Math.cos(yaw) + uz * Math.sin(yaw);
        bm.pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(hx * Math.sin(tilt), Math.cos(tilt), hz * Math.sin(tilt)));
      }
      if (crowd.visible) moveQueue(dt);
    },
    setZoom(ppm) { zoomOn = ppm >= CONFIG.detail.people; show(); },
    setMood(m) { night = m.lamps > 0; show(); }
  };
}
