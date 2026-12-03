// The town's ground between the houses: not one flat paving, but a patchwork of plots, as in the
// neighbourhoods of Kastoria. Lawns, orchards, vegetable gardens in rows, bare earth and tiled
// yards (more yards right by the houses); between neighbours a hedge, a low wall, or nothing.
// A whole plot is garden or field, as the town mask says at its middle, so the town's edge follows
// the plots' shapes: no stray specks of garden out in the fields, no fields cut in squares.
// The plots are cells round scattered points (one per cell of a grid), and the distance to a
// plot's border is the exact distance to the line halfway between two points.
// The same plots are worked out twice: in the land shader (GLSL, for the colours) and here in
// JavaScript (for where props.js plants garden trees), with the same hash in 32-bit floats.
import { CONFIG } from './config.js';

export const KIND = { yard: 0, lawn: 1, orchard: 2, veg: 3, soil: 4 };

const f = Math.fround, fract = (v) => f(v - Math.floor(v));
// "hash without sine" (Dave Hoskins), in 32-bit floats like the GPU
function hash(x, y) {
  let a = fract(f(x * f(0.1031))), b = fract(f(y * f(0.1031))), c = a;
  const d = f(f(f(a * f(b + 33.33)) + f(b * f(c + 33.33))) + f(c * f(a + 33.33)));
  a = f(a + d); b = f(b + d); c = f(c + d);
  return fract(f(f(a + b) * c));
}
const num = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

// The GLSL: gGarden(p, mpp) gives the colour at p (metres) and, in a, 1 where the plot is town
// ground, else 0 (mpp: metres per picture pixel, so thin lines stay about a pixel wide).
// Needs the uniforms uTown, uBuilt, uFrame and the garden colours.
export function gardenGLSL() {
  const G = CONFIG.gardens, K = G.kinds, B = G.borders;
  const c1 = K.lawn, c2 = c1 + K.orchard, c3 = c2 + K.veg;
  return `
float gHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 gSeed(vec2 id) { return 0.15 + 0.7 * vec2(gHash(id), gHash(id + 17.0)); }
vec4 gGarden(vec2 p, float mpp) {
  vec2 q = p / ${num(G.plot)}, c = floor(q), fq = q - c, mb = vec2(0.0), mr = vec2(0.0), nb = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 b = vec2(float(i), float(j)), r = b + gSeed(c + b) - fq;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mb = b; }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 b = mb + vec2(float(i), float(j)), r = b + gSeed(c + b) - fq;
    if (dot(mr - r, mr - r) > 0.00001) {
      float d = dot(0.5 * (mr + r), normalize(r - mr));
      if (d < md) { md = d; nb = b; }
    }
  }
  vec2 best = c + mb, mid = ((best + gSeed(best)) * ${num(G.plot)} - uFrame.xy) / uFrame.zw;
  if (texture2D(uTown, mid).r < 0.5) return vec4(0.0);
  float edge = md * ${num(G.plot)};
  float style = gHash(best + c + nb);              // the same from both sides of the border
  if (edge < max(${num(G.edge)}, mpp * 0.6) && style < ${num(B.hedge + B.wall)}) return vec4(style < ${num(B.hedge)} ? uHedge : uWall, 1.0);
  float built = texture2D(uBuilt, mid).r;
  float h = gHash(best + 5.3), h2 = gHash(best + 9.1), h3 = gHash(best + 2.7);
  if (h < ${num(G.yard[0])} + ${num(G.yard[1])} * built) {
    vec2 t = fract(p * 0.8);
    return vec4((mpp < 0.4 && (t.x < 0.1 || t.y < 0.1)) ? uYardGrout : uYard, 1.0);
  }
  if (h2 < ${num(c1)}) return vec4(uGarden, 1.0);
  if (h2 < ${num(c2)}) return vec4(uOrchard, 1.0);
  if (h2 < ${num(c3)}) {
    float a = h3 * 3.14159, s = fract(dot(p, vec2(cos(a), sin(a))) / 1.4);
    return vec4((mpp < 0.6 && s < 0.5) ? uSoil : uVeg, 1.0);
  }
  return vec4(uSoil, 1.0);
}`;
}

// The same in JavaScript, over the masks made in ground.js (town and built: bytes on a grid over
// frame F). kindAt(x, z) is null outside the town, else { kind, edge } (edge: metres to the
// plot's border).
export function makeGardens(masks, F) {
  const G = CONFIG.gardens, K = G.kinds;
  const c1 = K.lawn, c2 = c1 + K.orchard, c3 = c2 + K.veg;
  const sample = (tex, x, z) => {
    const { data, width: w, height: h } = tex.image;
    const cx = Math.min(w - 1, Math.max(0, Math.floor(((x - F.x0) / F.w) * w))), cz = Math.min(h - 1, Math.max(0, Math.floor(((z - F.z0) / F.d) * h)));
    return data[cz * w + cx] / 255;
  };
  const seed = (ix, iz) => [0.15 + 0.7 * hash(ix, iz), 0.15 + 0.7 * hash(ix + 17, iz + 17)];
  return {
    kindAt(x, z) {
      const qx = x / G.plot, qz = z / G.plot, cx = Math.floor(qx), cz = Math.floor(qz), fx = qx - cx, fz = qz - cz;
      let md = 8, mbx = 0, mbz = 0, mrx = 0, mrz = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const [sx, sz] = seed(cx + i, cz + j), rx = i + sx - fx, rz = j + sz - fz, d = rx * rx + rz * rz;
        if (d < md) { md = d; mbx = i; mbz = j; mrx = rx; mrz = rz; }
      }
      md = 8;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const bx = mbx + i, bz = mbz + j, [sx, sz] = seed(cx + bx, cz + bz), rx = bx + sx - fx, rz = bz + sz - fz;
        const dx = rx - mrx, dz = rz - mrz, l = Math.hypot(dx, dz);
        if (l * l > 0.00001) md = Math.min(md, (0.5 * (mrx + rx) * dx + 0.5 * (mrz + rz) * dz) / l);
      }
      const ix = cx + mbx, iz = cz + mbz, [sx, sz] = seed(ix, iz);
      if (sample(masks.town, (ix + sx) * G.plot, (iz + sz) * G.plot) < 0.5) return null;
      const built = sample(masks.built, (ix + sx) * G.plot, (iz + sz) * G.plot);
      const h = hash(ix + 5.3, iz + 5.3), h2 = hash(ix + 9.1, iz + 9.1);
      const kind = h < G.yard[0] + G.yard[1] * built ? KIND.yard : h2 < c1 ? KIND.lawn : h2 < c2 ? KIND.orchard : h2 < c3 ? KIND.veg : KIND.soil;
      return { kind, edge: md * G.plot };
    }
  };
}
