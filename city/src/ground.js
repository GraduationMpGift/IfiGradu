// The ground of one area: a slab (the edge of the diorama), residential land, parks and pitches,
// parking, and water with a slow shimmer.
import * as THREE from 'three';
import { CONFIG } from './config.js';

const Y = { residential: 0.01, green: 0.03, parking: 0.04, water: 0.02 };

function polygons(list, y) {
  const P = [];
  for (const pts of list) {
    let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []); } catch { continue; }
    for (const [a, b, c] of tris) {
      const A = pts[a], Bp = pts[b], Cp = pts[c];
      const up = (Bp[1] - A[1]) * (Cp[0] - A[0]) - (Bp[0] - A[0]) * (Cp[1] - A[1]);
      for (const p of up >= 0 ? [A, Bp, Cp] : [A, Cp, Bp]) P.push(p[0], y, p[1]);
    }
  }
  if (!P.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const n = new Float32Array(P.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}

function waterMaterial(mood) {
  const m = new THREE.MeshLambertMaterial({ color: mood.water });
  const uniforms = { uTime: { value: 0 }, uGlint: { value: new THREE.Color(mood.waterGlint) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;\nuniform float uTime;\nuniform vec3 uGlint;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vGround * 0.35;
  float w = sin(p.x * 1.7 + uTime * 0.9) * sin(p.y * 2.3 - uTime * 0.7) + sin((p.x + p.y) * 0.9 + uTime * 0.5) * 0.5;
  float g = smoothstep(1.05, 1.35, w);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGlint, g * 0.8); }`);
  };
  return { material: m, uniforms };
}

export function buildGround(world, mood) {
  const B = world.bounds, group = new THREE.Group();
  // the slab: its top is the ground, its sides show the cut
  const G = CONFIG.ground, side = new THREE.MeshLambertMaterial({ color: G.side });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(B.w, 6, B.d), [side, side, new THREE.MeshLambertMaterial({ color: G.slab }), side, side, side]);
  slab.position.set((B.x0 + B.x1) / 2, -3, (B.z0 + B.z1) / 2);
  group.add(slab);

  const add = (geo, mat) => { if (geo) group.add(new THREE.Mesh(geo, mat)); };
  add(polygons(world.residential, Y.residential), new THREE.MeshLambertMaterial({ color: G.residential }));
  const kind = (k) => world.green.filter((g) => g.kind === k).map((g) => g.pts);
  add(polygons([...kind('park'), ...kind('garden'), ...kind('grass')], Y.green), new THREE.MeshLambertMaterial({ color: '#2e5c3c' }));
  add(polygons(kind('forest'), Y.green), new THREE.MeshLambertMaterial({ color: '#1f4430' }));
  add(polygons(kind('pitch'), Y.green + 0.005), new THREE.MeshLambertMaterial({ color: '#3f7a46' }));
  add(polygons(world.parking, Y.parking), new THREE.MeshLambertMaterial({ color: '#3b404d' }));
  const water = waterMaterial(mood);
  add(polygons(world.water, Y.water), water.material);
  // streams and channels as thin water strips
  const ww = [];
  for (const w of world.waterways) for (let i = 0; i < w.pts.length - 1; i++) {
    const [ax, az] = w.pts[i], [bx, bz] = w.pts[i + 1], len = Math.hypot(bx - ax, bz - az) || 1, h = w.kind === 'river' ? 6 : 1.5;
    const nx = (-(bz - az) / len) * h, nz = ((bx - ax) / len) * h;
    ww.push([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]]);
  }
  add(polygons(ww, Y.water + 0.01), water.material);

  return {
    group,
    update(t) { water.uniforms.uTime.value = t; },
    setMood(m) { water.material.color.set(m.water); water.uniforms.uGlint.value.set(m.waterGlint); }
  };
}
