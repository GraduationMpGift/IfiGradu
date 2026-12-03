// A round fountain in a park (after its photo): a paved circle with a red band round it, a low
// basin of stone blocks with a blue rim, light turquoise water rippling, a tall jet in the middle
// with its spray falling back into the water, and a ring of little jets. At night the water is lit
// from below. A short paved path joins the circle to the nearest footpath. Placed at a point.
import * as THREE from 'three';
import { CONFIG } from './config.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texture(c, repeat = false) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// the paved circle seen from above: light paving, joints, a red band near the basin
function plazaPicture(R, P) {
  const F = CONFIG.fountain, n = 128, c = canvas(n, n), g = c.getContext('2d'), k = n / 2 / P;
  g.fillStyle = F.paving; g.fillRect(0, 0, n, n);
  g.strokeStyle = F.joints; g.lineWidth = 1;
  for (let x = 0; x < n; x += 5) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, n); g.stroke(); }
  for (let y = 0; y < n; y += 5) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(n, y + 0.5); g.stroke(); }
  g.strokeStyle = F.band; g.lineWidth = Math.max(2, F.bandWidth * k);
  g.beginPath(); g.arc(n / 2, n / 2, (R + F.bandOut) * k, 0, Math.PI * 2); g.stroke();
  return texture(c);
}
function bricks() {
  const F = CONFIG.fountain, c = canvas(16, 8), g = c.getContext('2d');
  g.fillStyle = F.stone; g.fillRect(0, 0, 16, 8);
  g.fillStyle = F.stoneJoint;
  g.fillRect(0, 3, 16, 1); g.fillRect(0, 7, 16, 1);
  for (const [x, y] of [[0, 0], [8, 0], [4, 4], [12, 4]]) g.fillRect(x, y, 1, 3);
  return texture(c, true);
}
function ripples() {
  const F = CONFIG.fountain, n = 32, c = canvas(n, n), g = c.getContext('2d');
  g.fillStyle = F.water; g.fillRect(0, 0, n, n);
  g.fillStyle = F.ripple;
  for (let i = 0; i < 14; i++) { const x = (i * 11) % n, y = (i * 7 + (i % 3) * 5) % n; g.fillRect(x, y, 3 + (i % 3), 1); }
  return texture(c, true);
}

export function buildFountain(place, world, terrain) {
  const F = CONFIG.fountain, G = terrain.heightAt, group = new THREE.Group();
  const [cx, cz] = place.at, R = F.radius, P = R + F.plaza;
  // level on the highest ground under the paved circle; a stone base below shows on a slope
  let top = -Infinity, low = Infinity;
  for (let i = 0; i < 24; i++) for (const r of [0, R, P]) {
    const a = (i / 24) * Math.PI * 2, h = G(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
    top = Math.max(top, h); low = Math.min(low, h);
  }
  const y0 = top + 0.38;
  const lambert = (o) => new THREE.MeshLambertMaterial(o);
  const plazaBase = new THREE.Mesh(new THREE.CylinderGeometry(P, P, y0 - low + 0.5, 48), lambert({ color: F.stone }));
  plazaBase.position.set(cx, (y0 + low - 0.5) / 2 - 0.01, cz);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(P, 48).rotateX(-Math.PI / 2), lambert({ map: plazaPicture(R, P) }));
  plaza.position.set(cx, y0, cz);
  group.add(plazaBase, plaza);

  // a short paved path to the nearest footpath
  let best = null;
  for (const rd of world.roads) {
    if (rd.car) continue;
    for (let i = 1; i < rd.pts.length; i++) {
      const [ax, az] = rd.pts[i - 1], [bx, bz] = rd.pts[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / l2)), x = ax + dx * t, z = az + dz * t, d = Math.hypot(x - cx, z - cz);
      if (!best || d < best.d) best = { d, x, z };
    }
  }
  if (best && best.d > P && best.d < F.pathReach) {
    const ux = (best.x - cx) / best.d, uz = (best.z - cz) / best.d, w = F.pathWidth / 2, pos = [];
    for (let s = P - 0.5; s < best.d; s += 1) {
      const s1 = Math.min(best.d, s + 1), q = [[s, -w], [s1, -w], [s1, w], [s, w]].map(([a, b]) => {
        const x = cx + ux * a - uz * b, z = cz + uz * a + ux * b; return [x, Math.max(G(x, z) + 0.37, a < P + 0.5 ? y0 - 0.01 : -Infinity), z];
      });
      pos.push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, lambert({ color: F.paving, side: THREE.DoubleSide })));
  }

  // the basin: a ring wall of stone blocks, the blue rim on top
  const wallTex = bricks(); wallTex.repeat.set(Math.round((2 * Math.PI * R) / 0.8), 2);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, F.wall, 48, 1, true), lambert({ map: wallTex, side: THREE.DoubleSide }));
  wall.position.set(cx, y0 + F.wall / 2, cz);
  const rimShape = new THREE.Shape().absarc(0, 0, R + 0.08, 0, Math.PI * 2, false);
  rimShape.holes.push(new THREE.Path().absarc(0, 0, R - F.rim, 0, Math.PI * 2, true));
  const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(rimShape, { depth: 0.12, bevelEnabled: false, curveSegments: 48 }).rotateX(-Math.PI / 2), lambert({ color: F.blue }));
  rim.position.set(cx, y0 + F.wall, cz);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R - F.rim, R - F.rim, F.wall, 48, 1, true), lambert({ color: F.blue, side: THREE.DoubleSide }));
  inner.position.copy(wall.position);
  group.add(wall, rim, inner);

  // the water, rippling; lit from below at night
  const waterTex = ripples(); waterTex.repeat.set(R / 1.5, R / 1.5);
  const waterMat = lambert({ map: waterTex, emissive: '#000000' });
  const water = new THREE.Mesh(new THREE.CircleGeometry(R - F.rim, 48).rotateX(-Math.PI / 2), waterMat);
  const wy = y0 + F.wall - 0.15;
  water.position.set(cx, wy, cz);
  group.add(water);

  // the jets: the tall one in the middle and a ring of small ones, as columns of white water, and
  // their spray: drops thrown up and falling back
  // no depth written, so the outline pass (it works from depth) leaves them white, not dark scribbles
  const jetMat = new THREE.MeshBasicMaterial({ color: F.spray, transparent: true, opacity: 0.9, depthWrite: false });
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, F.jet, 8).translate(0, F.jet / 2, 0), jetMat);
  jet.position.set(cx, wy, cz); jet.renderOrder = 6;
  group.add(jet);
  const smallJets = [];
  for (let k = 0; k < F.smallJets; k++) {
    const a = (k / F.smallJets) * Math.PI * 2, m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, F.smallJet, 6).translate(0, F.smallJet / 2, 0), jetMat);
    m.position.set(cx + Math.cos(a) * R * 0.55, wy, cz + Math.sin(a) * R * 0.55);
    m.renderOrder = 6; group.add(m); smallJets.push(m);
  }
  const drops = Array.from({ length: F.drops }, (_, i) => ({ a: (i * 2.399) % (Math.PI * 2), v: 0.6 + ((i * 37) % 10) / 20, t: (i / F.drops) * 1.6 }));
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(drops.length * 3), 3));
  const spray = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: F.spray, size: 2, sizeAttenuation: false, depthWrite: false }));
  spray.frustumCulled = false; spray.renderOrder = 6;
  group.add(spray);
  const moveDrops = (dt) => {
    const p = dropGeo.attributes.position.array, g = 9.8;
    drops.forEach((d, i) => {
      d.t += dt;
      // from the top of the jet: a little outwards, up a little more, then down into the basin, where
      // it is gone and starts again at the top
      let up = 2.2 * d.t - 0.5 * g * d.t * d.t;
      if (F.jet + up < 0) { d.t = 0; up = 0; }
      const out = d.v * 1.4 * d.t;
      p.set([cx + Math.cos(d.a) * out, wy + F.jet + up, cz + Math.sin(d.a) * out], i * 3);
    });
    dropGeo.attributes.position.needsUpdate = true;
  };
  moveDrops(0);

  // the light under the water at night
  const glowC = canvas(64, 64), gg = glowC.getContext('2d'), grad = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); gg.fillStyle = grad; gg.fillRect(0, 0, 64, 64);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(P * 2, P * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: texture(glowC), color: F.nightGlow, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.set(cx, wy + 0.05, cz);
  halo.material.map.magFilter = THREE.LinearFilter;
  group.add(halo);

  // keep the park's trees off the circle and the path
  const blocked = [Array.from({ length: 16 }, (_, i) => [cx + Math.cos((i / 16) * Math.PI * 2) * (P + 1.5), cz + Math.sin((i / 16) * Math.PI * 2) * (P + 1.5)])];
  if (best && best.d < F.pathReach) {
    const ux = (best.x - cx) / best.d, uz = (best.z - cz) / best.d, w = F.pathWidth / 2 + 1;
    blocked.push([[cx - uz * w, cz + ux * w], [best.x - uz * w, best.z + ux * w], [best.x + uz * w, best.z - ux * w], [cx + uz * w, cz - ux * w]]);
  }

  let night = true;
  return {
    group, blocked,
    update(dt) {
      waterTex.offset.x = (waterTex.offset.x + dt * F.flow) % 1;
      waterTex.offset.y = (waterTex.offset.y + dt * F.flow * 0.6) % 1;
      jet.scale.y = 1 + Math.sin(performance.now() / 260) * 0.04;
      moveDrops(dt);
    },
    setZoom() {},
    setMood(m) {
      night = m.lamps > 0;
      halo.visible = night;
      waterMat.emissive.set(night ? F.nightWater : '#000000');
    }
  };
}
