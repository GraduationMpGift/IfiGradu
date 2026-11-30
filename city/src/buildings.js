// Buildings: footprints raised to their height, flat roofs inside a small parapet.
// All walls of all buildings are one mesh. The windows are not a picture: the wall shader works
// them out from where it is on the wall (metres along, metres up), the building's storey height and
// its id, so 800 buildings still cost one draw call and no texture memory.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { rng, hash01, pick } from './random.js';
import { tint } from './tints.js';
import { pointInPolygon, distToSegment, signedArea } from './project.js';

// Shader code added to MeshLambertMaterial for the walls.
function wallMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWall;\nattribute vec2 aBld;\nvarying vec4 vWall;\nvarying vec2 vBld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;\nvBld = aBld;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vWall;   // metres along the wall, metres up, wall length, building height
varying vec2 vBld;    // building seed (0..1), storey height
uniform vec3 uGlass, uLit;
uniform float uGlow, uBay, uLitLo, uLitHi;
float cellHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float len = vWall.z, top = vWall.w, lvl = vBld.y;
  float bays = floor(len / uBay);
  float u = vWall.x - (len - bays * uBay) * 0.5, v = vWall.y;
  vec2 f = vec2(fract(u / uBay), fract(v / lvl));
  float onWall = step(0.0, u) * step(u, bays * uBay - 0.001) * step(0.0, v) * step(v, top - 0.4);
  float win = onWall * step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.82);
  float share = mix(uLitLo, uLitHi, fract(vBld.x * 7.31));
  float lit = win * step(cellHash(vec3(floor(u / uBay), floor(v / lvl), vBld.x * 97.0)), share);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGlass, win);
  totalEmissiveRadiance += uLit * lit * uGlow;
}`);
  };
  return m;
}

// An open-air theatre: a round paved stage and low tiers of seats curving round it, open on one
// side. Its size comes from the mapped outline (centre and mean radius).
function amphitheatre(t, H) {
  const T = CONFIG.theatre, g = new THREE.Group();
  const cx = t.pts.reduce((s, p) => s + p[0], 0) / t.pts.length, cz = t.pts.reduce((s, p) => s + p[1], 0) / t.pts.length;
  const R = t.pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cz), 0) / t.pts.length;
  const stone = tint(new THREE.MeshLambertMaterial(), 'theatreStone'), floor = tint(new THREE.MeshLambertMaterial(), 'theatreFloor');
  const stage = new THREE.Mesh(new THREE.CircleGeometry(R * T.stage, 32).rotateX(-Math.PI / 2), floor);
  const y0 = H(cx, cz);
  stage.position.set(cx, y0 + 0.12, cz);
  g.add(stage);
  const rad = THREE.MathUtils.degToRad, half = rad(T.opening) / 2, open = rad(T.openTo);
  const a0 = open + half, a1 = open + Math.PI * 2 - half, steps = 40;
  const ring = (1 - T.stage) / T.tiers;               // share of the radius each tier takes
  for (let k = 0; k < T.tiers; k++) {
    const r0 = R * (T.stage + ring * k), r1 = R * (T.stage + ring * (k + 1));
    // shape in (x, -z): after turning it flat, its depth becomes the height of the tier
    const pts = [];
    for (let i = 0; i <= steps; i++) { const a = a0 + ((a1 - a0) * i) / steps; pts.push(new THREE.Vector2(Math.cos(a) * r1, -Math.sin(a) * r1)); }
    for (let i = steps; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / steps; pts.push(new THREE.Vector2(Math.cos(a) * r0, -Math.sin(a) * r0)); }
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: T.tierHeight * (k + 1), bevelEnabled: false }).rotateX(-Math.PI / 2);
    const tier = new THREE.Mesh(geo, stone);
    tier.position.set(cx, y0 + 0.1, cz);
    g.add(tier);
  }
  return g;
}

export function buildBuildings(world, mood, terrain) {
  const H = terrain.heightAt;
  const group = new THREE.Group();
  const P = [], N = [], C = [], WALL = [], BLD = [];          // walls
  const RP = [], RC = [], RD = [];                             // roofs: positions, night colour, day colour
  const roofSpots = [];                                        // places for rooftop props: { x, z, y, r }
  const col = new THREE.Color();
  const parapet = CONFIG.parapet;

  for (const b of world.buildings) {
    const pts = b.pts, n = pts.length;
    if (n < 3) continue;
    const seed = hash01(b.id);
    const r = rng(seed * 1e9);
    const h = b.h, top = h + parapet, lvl = h / Math.max(1, b.levels);
    const base = Math.min(...pts.map(([x, z]) => H(x, z))) - 0.3;   // on the lowest ground under it
    col.set(pick(CONFIG.walls, r()));
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const nx = dz / len, nz = -dx / len;                     // outward (corners go round with positive area)
      // two triangles, outward facing: (a0, b1, b0) and (a0, a1, b1); u runs from b (left, seen from outside) to a
      const quad = [[ax, 0, az, len], [bx, top, bz, 0], [bx, 0, bz, 0], [ax, 0, az, len], [ax, top, az, len], [bx, top, bz, 0]];
      for (const [x, y, z, u] of quad) {
        P.push(x, base + y, z); N.push(nx, 0, nz); C.push(col.r, col.g, col.b);
        WALL.push(u, y, len, h); BLD.push(seed, lvl);
      }
    }
    // the flat roof, at the building height, inside the parapet
    const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
    let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch { tris = []; }
    const rc = new THREE.Color(pick(CONFIG.roofs, r())), rd = new THREE.Color(pick(CONFIG.roofsDay, r()));
    for (const [a, bb, c] of tris) {
      const [ax, az] = pts[a], [bx, bz] = pts[bb], [cx, cz] = pts[c];
      const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      const order = up >= 0 ? [pts[a], pts[bb], pts[c]] : [pts[a], pts[c], pts[bb]];
      for (const [x, z] of order) { RP.push(x, base + h, z); RC.push(rc.r, rc.g, rc.b); RD.push(rd.r, rd.g, rd.b); }
    }
    // a few rooftop props, at least 1 m from the edge
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const [lo, hi] = CONFIG.props.roofProps;
    const want = Math.abs(signedArea(pts)) > 40 ? lo + Math.floor(r() * (hi - lo + 1)) : 0;
    for (let k = 0, tries = 0; k < want && tries < 20; tries++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (!pointInPolygon(x, z, pts)) continue;
      let edge = Infinity;
      for (let i = 0; i < n; i++) edge = Math.min(edge, distToSegment(x, z, ...pts[i], ...pts[(i + 1) % n]));
      if (edge < 1.2) continue;
      roofSpots.push({ x, z, y: base + h, r: r() });
      k++;
    }
  }

  const uniforms = {
    uGlass: { value: new THREE.Color(mood.glass) }, uLit: { value: new THREE.Color(mood.windowLit) },
    uGlow: { value: mood.windowGlow }, uBay: { value: CONFIG.window.bay },
    uLitLo: { value: CONFIG.window.lit[0] }, uLitHi: { value: CONFIG.window.lit[1] }
  };
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  wg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  wg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  wg.setAttribute('aWall', new THREE.Float32BufferAttribute(WALL, 4));
  wg.setAttribute('aBld', new THREE.Float32BufferAttribute(BLD, 2));
  const walls = new THREE.Mesh(wg, wallMaterial(uniforms));
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3));
  const roofNight = new THREE.Float32BufferAttribute(RC, 3), roofDay = new THREE.Float32BufferAttribute(RD, 3);
  rg.setAttribute('color', roofNight);
  rg.computeVertexNormals();
  const roofs = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  group.add(walls, roofs);
  for (const t of world.theatres ?? []) group.add(amphitheatre(t, H));

  return {
    group, roofSpots,
    setMood(m, name) {
      uniforms.uGlass.value.set(m.glass); uniforms.uLit.value.set(m.windowLit); uniforms.uGlow.value = m.windowGlow;
      rg.setAttribute('color', name === 'day' ? roofDay : roofNight);
    }
  };
}
