// The ground's real shape and what covers it: heights above the lake on a grid, and a land cover
// map over the same frame (fields, grass, woods, scrub; both made by tools/terrain.mjs). Without
// them the ground is flat and plain.
import * as THREE from 'three';

export async function loadTerrain() {
  const base = `${import.meta.env.BASE_URL}data/`;
  try {
    const meta = await (await fetch(base + 'terrain.json')).json();
    const [buf, cover] = await Promise.all([
      fetch(base + meta.heights.file).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
      meta.landcover ? loadCover(base + meta.landcover.file) : null
    ]);
    return makeTerrain(meta, new Int16Array(buf), cover);
  } catch (e) {
    console.warn('No terrain, the ground stays flat:', e.message);
    return flat();
  }
}

export function flat() {
  return { heightAt: () => 0, landcover: null, meta: null };
}

// The land cover PNG holds one grey level per kind (kind x 50). It becomes a texture with one
// channel per kind (red fields, green grass, blue woods, alpha scrub), softened a little; the ground
// shader shows whichever kind is strongest at each point, so the edges between kinds are smooth
// curves rather than the steps of the 8 m cells.
async function loadCover(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const w = img.width, h = img.height, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const grey = g.getImageData(0, 0, w, h).data;
  let a = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) a[i * 4 + Math.min(3, Math.round(grey[i * 4] / 50))] = 1;
  // one 3 x 3 box blur
  const b = new Float32Array(a.length);
  for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) for (let k = 0; k < 4; k++) {
    let s = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += a[(Math.min(h - 1, Math.max(0, r + j)) * w + Math.min(w - 1, Math.max(0, q + i))) * 4 + k];
    b[(r * w + q) * 4 + k] = s / 9;
  }
  const bytes = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) bytes[i] = Math.round(b[i] * 255);
  const tex = new THREE.DataTexture(bytes, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeTerrain(meta, grid, cover) {
  const { x0, z0, cell, cols, rows, scale } = meta.heights;
  const at = (c, r) => grid[Math.max(0, Math.min(rows - 1, r)) * cols + Math.max(0, Math.min(cols - 1, c))] * scale;
  // Height above the lake at any point, on the same two triangles per grid cell that the ground
  // is drawn with (see groundGrid), so roads and buildings sit exactly on it.
  function heightAt(x, z) {
    const gx = (x - x0) / cell, gz = (z - z0) / cell, c = Math.floor(gx), r = Math.floor(gz), fx = gx - c, fz = gz - r;
    const a = at(c, r), b = at(c + 1, r), d = at(c, r + 1), e = at(c + 1, r + 1);
    return fx + fz <= 1 ? a + (b - a) * fx + (d - a) * fz : e + (d - e) * (1 - fx) + (b - e) * (1 - fz);
  }
  return { heightAt, landcover: cover && { texture: cover, ...meta.landcover }, meta };
}

// A grid over a frame that follows the ground, lift metres above it. Points every `step` metres.
export function groundGrid(terrain, frame, step, lift = 0) {
  // with real heights, the points are the elevation grid's own points (covering the frame), so
  // every grid made here has the same triangles as heightAt
  const g = terrain.meta?.heights;
  let gx0 = frame.x0, gz0 = frame.z0, sx = step, sz = step, cols, rows;
  if (g) {
    const c0 = Math.max(0, Math.floor((frame.x0 - g.x0) / g.cell)), c1 = Math.min(g.cols - 1, Math.ceil((frame.x0 + frame.w - g.x0) / g.cell));
    const r0 = Math.max(0, Math.floor((frame.z0 - g.z0) / g.cell)), r1 = Math.min(g.rows - 1, Math.ceil((frame.z0 + frame.d - g.z0) / g.cell));
    gx0 = g.x0 + c0 * g.cell; gz0 = g.z0 + r0 * g.cell; sx = sz = g.cell; cols = c1 - c0 + 1; rows = r1 - r0 + 1;
  } else {
    cols = Math.max(2, Math.ceil(frame.w / step) + 1); rows = Math.max(2, Math.ceil(frame.d / step) + 1);
    sx = frame.w / (cols - 1); sz = frame.d / (rows - 1);
  }
  const P = new Float32Array(cols * rows * 3), I = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = gx0 + c * sx, z = gz0 + r * sz;
    P.set([x, terrain.heightAt(x, z) + lift, z], (r * cols + c) * 3);
  }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
    I.push(a, d, b, b, d, e);                        // both facing up
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setIndex(I);
  geo.computeVertexNormals();
  return geo;
}
