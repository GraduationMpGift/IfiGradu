// The ground: land, residential land, woods, scrub, fields, parks, pitches, parking, and the lake.
// It reaches past the edge of the map (the outer frame), where the picture fades into the night,
// so the map does not end in a hard cut.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { tint } from './tints.js';
import { groundGrid } from './terrain.js';
import { gardenGLSL, makeGardens } from './gardens.js';

const Y = { land: 0, residential: 0.01, green: 0.03, parking: 0.04, water: 0.05, stream: 0.06 };

function polygons(list, y, heightAt = () => 0) {
  const P = [];
  for (const pts of list) {
    let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []); } catch { continue; }
    for (const [a, b, c] of tris) {
      const A = pts[a], Bp = pts[b], Cp = pts[c];
      const up = (Bp[1] - A[1]) * (Cp[0] - A[0]) - (Bp[0] - A[0]) * (Cp[1] - A[1]);
      for (const p of up >= 0 ? [A, Bp, Cp] : [A, Cp, Bp]) P.push(p[0], heightAt(p[0], p[1]) + y, p[1]);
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

// ---- small greyscale maps over the outer frame, for the water shader ----

// Rasterise shapes (or dots) into one byte per cell, then soften with three box blurs (about a
// Gaussian). Returns a texture; row 0 is the frame's north edge.
function softMap(F, scale, draw, radius) {
  const w = Math.ceil(F.w / scale), h = Math.ceil(F.d / scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  draw(g, (x) => (x - F.x0) / scale, (z) => (z - F.z0) / scale);
  const rgba = g.getImageData(0, 0, w, h).data;
  let a = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = rgba[i * 4 + 3] / 255;
  const pass = (src, dst, horizontal) => {
    const n = horizontal ? w : h, m = horizontal ? h : w, at = (i, j) => (horizontal ? j * w + i : i * w + j);
    for (let j = 0; j < m; j++) {
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += src[at(Math.min(n - 1, Math.max(0, i)), j)];
      for (let i = 0; i < n; i++) {
        dst[at(i, j)] = sum / (radius * 2 + 1);
        sum += src[at(Math.min(n - 1, i + radius + 1), j)] - src[at(Math.max(0, i - radius), j)];
      }
    }
  };
  for (let k = 0; k < 3; k++) { pass(a, b, true); pass(b, a, false); }
  const bytes = new Uint8Array(w * h);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.round(Math.min(1, a[i]) * 255);
  const tex = new THREE.DataTexture(bytes, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// The lake: lighter in the shallows, deep blue further out, a soft line of foam at the shore that
// comes and goes, short glints drifting over it, and at night the lamps' light on the water.
function waterMaterial(mood, F, shore) {
  const W = CONFIG.water;
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const uniforms = {
    uTime: { value: 0 }, uShore: { value: shore }, uLights: { value: null }, uFrame: { value: new THREE.Vector4(F.x0, F.z0, F.w, F.d) },
    uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() },
    uGlint: { value: new THREE.Color() }, uLampColor: { value: new THREE.Color(W.lampColor) }, uLamps: { value: 0 }, uHasLights: { value: 0 },
    uReeds: { value: null }, uHasReeds: { value: 0 }, uReedWater: { value: new THREE.Color() }
  };
  const set = (md) => {
    uniforms.uShallow.value.set(md.waterShallow); uniforms.uDeep.value.set(md.water); uniforms.uReedWater.value.set(md.waterReeds);
    uniforms.uFoam.value.set(md.waterFoam); uniforms.uGlint.value.set(md.waterGlint); uniforms.uLamps.value = md.lamps * W.lampStrength;
  };
  set(mood);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vGround;
uniform float uTime, uLamps, uHasLights, uHasReeds;
uniform sampler2D uShore, uLights, uReeds;
uniform vec4 uFrame;
uniform vec3 uShallow, uDeep, uFoam, uGlint, uLampColor, uReedWater;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 uv = (vGround - uFrame.xy) / uFrame.zw;
  float depth = texture2D(uShore, uv).r;                       // 0 at the shore, 1 well out
  vec3 col = mix(uShallow, uDeep, smoothstep(0.3, 0.8, depth));
  // glints: short dashes drifting slowly, each blinking on and off
  vec2 q = vec2(vGround.x + uTime * 0.6, vGround.y - uTime * 0.15);
  vec2 cell = floor(q / vec2(8.0, 3.0)), f = fract(q / vec2(8.0, 3.0));
  float h = wHash(cell);
  float dash = step(0.15, f.x) * step(f.x, 0.5) * step(0.4, f.y) * step(f.y, 0.62);
  float blink = step(0.45, sin(uTime * 1.2 + h * 40.0));
  col = mix(col, uGlint, dash * blink * step(h, 0.05 + 0.1 * depth) * 0.9);
  // a lake has no surf: only a faint ripple line along open shores
  float reeds = uHasReeds > 0.5 ? texture2D(uReeds, uv).r : 0.0;
  float band = smoothstep(0.02, 0.05, depth) * (1.0 - smoothstep(0.07, 0.12, depth));
  float swell = 0.5 + 0.5 * sin(uTime * 0.9 - depth * 60.0 + vGround.x * 0.02);
  col = mix(col, uFoam, band * swell * 0.25 * (1.0 - reeds));
  // where reeds grow the shallows are muddy and weedy, in patches
  float patchy = wHash(floor(vGround / 4.0));
  col = mix(col, uReedWater, step(0.4, reeds) * step(0.55, patchy + reeds * 0.4));
  diffuseColor.rgb = col;
  // lamplight on the water, broken up by the ripples
  if (uHasLights > 0.5) {
    float lamp = texture2D(uLights, uv).r;
    float wobble = 0.55 + 0.45 * sin(vGround.x * 0.7 + uTime * 2.1) * sin(vGround.y * 1.9 - uTime * 1.6);
    totalEmissiveRadiance += uLampColor * lamp * wobble * uLamps * (1.0 - smoothstep(0.15, 0.6, depth));   // only near the shore
  }
}`);
  };
  return { material: m, uniforms, set };
}

// The land, in flat colours like the rest of the picture: the land cover (fields, grass, woods, dry
// scrub) out of town, gardens and yards round the buildings (gardens.js; far out, where the plots
// would be smaller than a few pixels, plain paving), and a lawn along the lake shore. The hills get
// their shape from the light alone. Without terrain data, all paving.
function landMaterial(terrain, masks, F) {
  if (!terrain.landcover) return tint(new THREE.MeshLambertMaterial(), 'slab');
  const L = terrain.landcover, m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const colour = () => ({ value: new THREE.Color() });
  const uniforms = {
    uCover: { value: L.texture }, uCoverFrame: { value: new THREE.Vector4(L.x0, L.z0, L.w, L.d) },
    uTown: { value: masks.town }, uBuilt: { value: masks.built }, uLakeside: { value: masks.lakeside },
    uFrame: { value: new THREE.Vector4(F.x0, F.z0, F.w, F.d) },
    uField: colour(), uGrass: colour(), uWoods: colour(), uScrub: colour(), uPaved: colour(), uLawn: colour(),
    uGarden: colour(), uOrchard: colour(), uVeg: colour(), uSoil: colour(), uYard: colour(), uYardGrout: colour(), uHedge: colour(), uWall: colour(),
    uFieldAlt: colour()
  };
  for (const [u, key] of [['uField', 'farm'], ['uGrass', 'grass'], ['uWoods', 'forest'], ['uScrub', 'scrub'], ['uPaved', 'slab'], ['uLawn', 'lawn'],
    ['uGarden', 'garden'], ['uOrchard', 'orchard'], ['uVeg', 'veg'], ['uSoil', 'soil'], ['uYard', 'yard'], ['uYardGrout', 'yardGrout'], ['uHedge', 'hedge'], ['uWall', 'gardenWall'], ['uFieldAlt', 'farmAlt']]) tint(m, key, uniforms[u]);
  const LD = CONFIG.terrain.land, num = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vGround;
uniform sampler2D uCover, uTown, uBuilt, uLakeside;
uniform vec4 uCoverFrame, uFrame;
uniform vec3 uField, uGrass, uWoods, uScrub, uPaved, uLawn, uGarden, uOrchard, uVeg, uSoil, uYard, uYardGrout, uHedge, uWall, uFieldAlt;
${gardenGLSL()}
// smooth value noise, for soft patches of a second shade
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  // the strongest kind of land cover here
  vec4 k = texture2D(uCover, (vGround - uCoverFrame.xy) / uCoverFrame.zw);
  vec3 col = uField; float best = k.r; int kind = 0;
  if (k.g > best) { best = k.g; col = uGrass; kind = 1; }
  if (k.b > best) { best = k.b; col = uWoods; kind = 2; }
  if (k.a > best) { best = k.a; col = uScrub; kind = 3; }
  vec2 uv = (vGround - uFrame.xy) / uFrame.zw, w = fwidth(vGround);
  // not one flat colour: soft patches of a second shade (lighter strips in the fields, greener
  // grass in the scrub and the meadows), and small bushes dotted over the scrub
  float n = gNoise(vGround / ${num(LD.patch)}) * 0.82 + gNoise(vGround / ${num(LD.patch / 3)}) * 0.18;
  float patchy = step(${num(LD.patchShare)}, n);
  if (kind == 0) col = mix(col, uFieldAlt, patchy);
  else if (kind == 1) col = mix(col, uLawn, patchy);
  else if (kind == 3) {
    col = mix(col, uGrass, patchy);
    vec2 bc = floor(vGround / ${num(LD.bushCell)}), bo = (bc + 0.2 + 0.6 * vec2(gHash(bc + 3.1), gHash(bc + 7.7))) * ${num(LD.bushCell)};
    if (min(w.x, w.y) < 1.2 && gHash(bc) < ${num(LD.bushes)} && length(vGround - bo) < ${num(LD.bushSize)}) col = uWoods;
  }
  // gardens round the buildings (one lawn far out), a lawn along the lake (but not right by buildings)
  if (max(w.x, w.y) > ${CONFIG.gardens.farOut.toFixed(1)}) col = mix(col, uGarden, step(0.5, texture2D(uTown, uv).r));
  else { vec4 gd = gGarden(vGround, min(w.x, w.y)); col = mix(col, gd.rgb, gd.a); }
  col = mix(col, uLawn, step(0.5, texture2D(uLakeside, uv).r) * (1.0 - step(0.5, texture2D(uBuilt, uv).r)));
  diffuseColor.rgb = col;
}`);
  };
  return m;
}

export function buildGround(world, mood, terrain) {
  const F = world.outer, B = world.bounds, group = new THREE.Group();
  const lambert = (key) => tint(new THREE.MeshLambertMaterial(), key);   // coloured by mood
  const S = CONFIG.terrain;
  // grids that follow the ground: the whole frame for the land, the map for the area fills
  const landGrid = groundGrid(terrain, F, S.cell);
  const mapFrame = { x0: B.x0, z0: B.z0, w: B.w, d: B.d };
  // a grid just over the given outlines (with a cell to spare), lift metres above the ground
  const fillGrid = (lift, list) => {
    if (!list.length) return null;
    const xs = list.flat().map((p) => p[0]), zs = list.flat().map((p) => p[1]);
    const x0 = Math.max(mapFrame.x0, Math.min(...xs) - S.cell), x1 = Math.min(mapFrame.x0 + mapFrame.w, Math.max(...xs) + S.cell);
    const z0 = Math.max(mapFrame.z0, Math.min(...zs) - S.cell), z1 = Math.min(mapFrame.z0 + mapFrame.d, Math.max(...zs) + S.cell);
    return groundGrid(terrain, { x0, z0, w: x1 - x0, d: z1 - z0 }, S.cell, lift);
  };

  // the land
  const W = CONFIG.water, scale = W.mapScale;
  // buildings grown by r metres (outline and a wide pen), softened by blur cells
  const aroundBuildings = (r, blur = 1) => softMap(F, scale, (g, X, Z) => {
    g.lineWidth = (2 * r) / scale; g.lineJoin = 'round';
    for (const b of world.buildings) {
      g.beginPath();
      b.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      g.closePath(); g.fill(); g.stroke();
    }
  }, blur);
  const lakeOutline = (g, X, Z) => {
    g.beginPath();
    for (const pts of world.water) { pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); }
  };
  const masks = terrain.landcover ? {
    // a wide blur: only where buildings stand close together is it strong enough to pave the ground
    town: aroundBuildings(S.townGround, S.townBlur),
    built: aroundBuildings(S.lawnClear),
    lakeside: softMap(F, scale, (g, X, Z) => { g.lineWidth = (2 * S.lakeside) / scale; lakeOutline(g, X, Z); g.stroke(); }, 1)
  } : null;
  const landMat = landMaterial(terrain, masks, F);
  const gardens = masks ? makeGardens(masks, F) : null;   // where the garden trees go (props.js)
  // the land is not drawn inside the lake outline (stencil bit 1, see area()), so the shore is the
  // mapped shoreline, not wherever the ground's triangles happen to cross the water level
  Object.assign(landMat, {
    stencilWrite: true, stencilWriteMask: 0, stencilRef: 1, stencilFuncMask: 1, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp
  });
  const land = new THREE.Mesh(landGrid, landMat);
  land.renderOrder = -8;                               // after the stencil marks are made
  group.add(land);

  // Areas are not triangulated: the lake and the woods have long, twisted outlines that break the
  // triangulation. Each outline is drawn as a fan of triangles from its first corner that only flips
  // one stencil bit, so every point inside ends up flipped an odd number of times. Then a grid that
  // follows the ground is drawn in that area's colour only where its bit is set. Each kind of area
  // has its own bit, so they never disturb one another.
  function area(list, geometry, material, bit) {
    if (!geometry) return;
    const fan = [];
    for (const pts of list) {
      const [x0, z0] = pts[0];
      for (let i = 1; i < pts.length - 1; i++) fan.push(x0, 0, z0, pts[i][0], 0, pts[i][1], pts[i + 1][0], 0, pts[i + 1][1]);
    }
    if (!fan.length) return;
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fan, 3));
    const marks = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({
      colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      stencilWrite: true, stencilWriteMask: bit, stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.InvertStencilOp, stencilZFail: THREE.InvertStencilOp, stencilZPass: THREE.InvertStencilOp
    }));
    marks.renderOrder = -10; marks.frustumCulled = false;
    Object.assign(material, {
      stencilWrite: true, stencilWriteMask: 0, stencilRef: bit, stencilFuncMask: bit, stencilFunc: THREE.EqualStencilFunc,
      stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp
    });
    const fill = new THREE.Mesh(geometry, material);
    fill.renderOrder = -9;
    group.add(marks, fill);
  }
  const kind = (...k) => world.green.filter((g) => k.includes(g.kind)).map((g) => g.pts);
  if (!terrain.landcover) {
    // no land cover map: woods, scrub, grass and fields from OpenStreetMap
    const flatFrame = (lift) => groundGrid(terrain, F, S.cell, lift);
    area(world.residential, flatFrame(Y.residential), lambert('residential'), 128);
    area(kind('farm'), flatFrame(Y.green - 0.015), lambert('farm'), 64);
    area(kind('scrub'), flatFrame(Y.green - 0.01), lambert('scrub'), 8);
    area(kind('grass'), flatFrame(Y.green - 0.005), lambert('grass'), 2);
  } else {
    // lawns mapped in town show through the paving
    area(kind('grass'), fillGrid(Y.green - 0.005, kind('grass')), lambert('lawn'), 2);
  }
  // in town, parks, pitches and car parks keep their own colours
  area(kind('park', 'garden'), fillGrid(Y.green + 0.002, kind('park', 'garden')), lambert('park'), 16);
  area(kind('pitch'), fillGrid(Y.parking + 0.005, kind('pitch')), lambert('pitch'), 4);
  area(world.parking, fillGrid(Y.parking, world.parking), lambert('parking'), 32);

  // the lake, with its shore map
  const shore = softMap(F, W.mapScale, (g, X, Z) => {
    g.beginPath();
    for (const pts of world.water) { pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); }
    g.fill('evenodd');
  }, W.shoreBlur);
  const water = waterMaterial(mood, F, shore);
  area(world.water, new THREE.PlaneGeometry(F.w, F.d).rotateX(-Math.PI / 2).translate((F.x0 + F.x1) / 2, Y.water, (F.z0 + F.z1) / 2), water.material, 1);

  // streams and channels as thin strips of the same water
  const ww = [];
  for (const w of world.waterways) for (let i = 0; i < w.pts.length - 1; i++) {
    const [ax, az] = w.pts[i], [bx, bz] = w.pts[i + 1], len = Math.hypot(bx - ax, bz - az) || 1, h = w.kind === 'river' ? 6 : 1.5;
    const nx = (-(bz - az) / len) * h, nz = ((bx - ax) / len) * h;
    ww.push([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]]);
  }
  const streams = polygons(ww, Y.stream, terrain.heightAt);
  if (streams) group.add(new THREE.Mesh(streams, lambert('stream')));

  return {
    group, gardens,
    update(t) { water.uniforms.uTime.value = t; },
    // The lamps' light on the water: their positions blurred into a soft map.
    setLights(lamps) {
      if (!lamps.length) return;
      water.uniforms.uLights.value = softMap(F, W.mapScale, (g, X, Z) => {
        for (const l of lamps) { g.beginPath(); g.arc(X(l.x), Z(l.z), W.lampRadius / W.mapScale, 0, Math.PI * 2); g.fill(); }
      }, W.lampBlur);
      water.uniforms.uHasLights.value = 1;
    },
    // Where reeds grow along the shore (lines of the shore, from shore.js): the water there turns
    // to a muddy, weedy green.
    setReeds(lines) {
      if (!lines.length) return;
      water.uniforms.uReeds.value = softMap(F, W.mapScale, (g, X, Z) => {
        g.lineWidth = (2 * CONFIG.shore.reedWater) / W.mapScale; g.lineCap = 'round';
        for (const pts of lines) { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); }
      }, 1);
      water.uniforms.uHasReeds.value = 1;
    },
    setMood(m) { water.set(m); }
  };
}
