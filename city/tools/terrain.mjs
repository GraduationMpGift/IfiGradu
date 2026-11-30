// Real heights and real land cover for the map.
//
//   npm run terrain                         (add  -- --preview out.png  to see the land cover in colour)
// Downloads (once, cached under ../reference/):
//   satellite/tiles/   Sentinel-2 cloudless 2024 tiles by EOX (s2maps.eu), zoom 15, about 3.6 m a pixel
//   dem/               Copernicus DEM GLO-30, the 1 x 1 degree tile round Kastoria (heights every 30 m)
// Writes:
//   public/data/landcover.png   what covers the land, one grey level per kind (fields, grass, woods,
//                               dry scrub), over the map's outer frame. Worked out from the colours of
//                               the satellite picture; the picture itself is not shown.
//   public/data/terrain.bin     heights on a 25 m grid over the same frame, decimetres above the lake (Int16)
//   public/data/terrain.json    where the grid and the land cover sit, in map metres
//
// The heights are smoothed (the elevation model includes roofs and treetops), the lake's own level
// becomes 0 and the land is at least a low bank above it. Inside the mapped lake outline the ground
// is never drawn, so the shore is exactly the mapped shoreline.
// Satellite: Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (contains modified
// Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. Heights: Copernicus DEM GLO-30, © DLR e.V. 2010-2014
// and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { deflateSync, crc32 } from 'node:zlib';
import { fromFile } from 'geotiff';
import { AREAS } from '../src/areas.js';
import { CONFIG } from '../src/config.js';
import { toFeatures } from '../src/osm.js';
import { projectFeatures, pointInPolygon } from '../src/project.js';

const here = (p) => new URL(p, import.meta.url);
const REF = here('../../reference/');
const T = CONFIG.terrain;
const AGENT = { 'User-Agent': 'map-tracing-script/0.1' };

const box = AREAS.kastoria.box;
const data = JSON.parse(readFileSync(here('../public/data/kastoria.json'), 'utf8'));
const world = projectFeatures(toFeatures(data), box);
const F = world.outer;
// map metres back to latitude and longitude (the same projection as project.js)
const K = (Math.PI / 180) * 6378137, lat0 = (box.north + box.south) / 2, lon0 = (box.east + box.west) / 2, cosLat = Math.cos((lat0 * Math.PI) / 180);
const toLL = (x, z) => ({ lon: lon0 + x / (cosLat * K), lat: lat0 - z / K });

// ---------------------------------------------------------------- satellite picture
async function satellite() {
  const Z = T.satelliteZoom, S = T.satelliteScale;
  const W = Math.ceil(F.w / S), H = Math.ceil(F.d / S);
  const merc = ({ lat, lon }) => {
    const n = 256 * 2 ** Z, r = (lat * Math.PI) / 180;
    return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
  };
  const [ax, ay] = merc(toLL(F.x0, F.z0)), [bx, by] = merc(toLL(F.x1, F.z1));
  const tx0 = Math.floor(ax / 256), tx1 = Math.floor(bx / 256), ty0 = Math.floor(ay / 256), ty1 = Math.floor(by / 256);
  const dir = new URL('satellite/tiles/', REF);
  mkdirSync(dir, { recursive: true });
  const tiles = new Map();
  let fetched = 0;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const file = new URL(`${T.satelliteLayer}_${Z}_${ty}_${tx}.jpg`, dir);
    if (!existsSync(file)) {
      const res = await fetch(`https://tiles.maps.eox.at/wmts/1.0.0/${T.satelliteLayer}/default/g/${Z}/${ty}/${tx}.jpg`, { headers: AGENT });
      if (!res.ok) throw new Error(`tile ${Z}/${ty}/${tx}: HTTP ${res.status}`);
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      fetched++;
    }
    tiles.set(tx + ',' + ty, jpeg.decode(readFileSync(file), { useTArray: true }));
  }
  console.log(`satellite: ${(tx1 - tx0 + 1) * (ty1 - ty0 + 1)} tiles (${fetched} downloaded now), picture ${W} x ${H}`);
  // sample the tiles (bilinear) at the middle of every output pixel
  const px = (gx, gy) => {
    const t = tiles.get(Math.floor(gx / 256) + ',' + Math.floor(gy / 256));
    if (!t) return [0, 0, 0];
    const i = ((Math.floor(gy) & 255) * 256 + (Math.floor(gx) & 255)) * 4;
    return [t.data[i], t.data[i + 1], t.data[i + 2]];
  };
  const out = Buffer.alloc(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const [mx, my] = merc(toLL(F.x0 + (i + 0.5) * S, F.z0 + (j + 0.5) * S));
    const x = mx - 0.5, y = my - 0.5, fx = x - Math.floor(x), fy = y - Math.floor(y);
    const a = px(x, y), b = px(x + 1, y), c = px(x, y + 1), d = px(x + 1, y + 1);
    const o = (j * W + i) * 4;
    for (let k = 0; k < 3; k++) out[o + k] = Math.round((a[k] * (1 - fx) + b[k] * fx) * (1 - fy) + (c[k] * (1 - fx) + d[k] * fx) * fy);
    out[o + 3] = 255;
  }
  return { W, H, S, data: out };
}

// ---------------------------------------------------------------- land cover
// A PNG (8-bit grey or RGB), enough for the land cover map.
function png(w, h, channels, data) {
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const tb = Buffer.concat([Buffer.from(type, 'ascii'), body]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(tb) >>> 0);
    return Buffer.concat([len, tb, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = channels === 3 ? 2 : 0;
  const row = w * channels + 1, raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) data.copy(raw, y * row + 1, y * w * channels, (y + 1) * w * channels);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Fill a polygon into a grid of cells (even-odd scanlines), calling f(index) for every cell inside.
function fillPolygon(pts, x0, z0, cell, w, h, f) {
  const zs = pts.map((p) => p[1]);
  const r0 = Math.max(0, Math.floor((Math.min(...zs) - z0) / cell)), r1 = Math.min(h - 1, Math.ceil((Math.max(...zs) - z0) / cell));
  for (let r = r0; r <= r1; r++) {
    const z = z0 + (r + 0.5) * cell, xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, az] = pts[j], [bx, bz] = pts[i];
      if ((az > z) !== (bz > z)) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k] - x0) / cell - 0.5)), c1 = Math.min(w - 1, Math.floor((xs[k + 1] - x0) / cell - 0.5));
      for (let c = c0; c <= c1; c++) f(r * w + c);
    }
  }
}

// Kinds of land cover (the grey level in the PNG is kind x 50).
const KIND = { field: 0, grass: 1, woods: 2, scrub: 3 };
function landcover(sat) {
  const L = T.landcover, cell = L.cell, k = Math.round(cell / sat.S);
  const w = Math.floor(sat.W / k), h = Math.floor(sat.H / k);
  const kinds = new Uint8Array(w * h);
  // 1. by colour: average the satellite pixels in each cell, then sort by greenness and brightness
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    let R = 0, G = 0, B = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const o = ((r * k + j) * sat.W + c * k + i) * 4;
      R += sat.data[o]; G += sat.data[o + 1]; B += sat.data[o + 2];
    }
    R /= k * k; G /= k * k; B /= k * k;
    const bright = (R + G + B) / 3, green = 2 * G - R - B;
    kinds[r * w + c] =
      bright < L.woodsBelow && green > L.woodsGreen ? KIND.woods :
      green > L.grassGreen ? KIND.grass :
      bright < L.scrubBelow ? KIND.scrub : KIND.field;
  }
  // 2. where OpenStreetMap maps woods it wins (the peninsula's woods look grey from space)
  const osm = { forest: KIND.woods };
  for (const g of world.green) if (osm[g.kind] !== undefined) fillPolygon(g.pts, F.x0, F.z0, cell, w, h, (i) => { kinds[i] = osm[g.kind]; });
  // 3. the lake, and the cells next to it, are not known: from space the shore mixes with the dark
  // water and would come out as a band of woods all round the lake. They take their neighbours' kind.
  const NONE = 255, wet = new Uint8Array(w * h);
  for (const pts of world.water) fillPolygon(pts, F.x0, F.z0, cell, w, h, (i) => { wet[i] = 1; });
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    let near = false;
    for (let j = -L.shore; j <= L.shore && !near; j++) for (let i = -L.shore; i <= L.shore; i++) {
      const rr = r + j, cc = c + i;
      if (rr >= 0 && rr < h && cc >= 0 && cc < w && wet[rr * w + cc]) { near = true; break; }
    }
    if (near) kinds[r * w + c] = NONE;
  }
  // 4. tidy: the most common known kind round each cell, a few times (no single-cell speckle, and
  // the unknown cells fill in from their neighbours)
  let a = kinds, b = new Uint8Array(w * h);
  const R = L.tidy;
  for (let pass = 0, unknown = 1; pass < L.tidyPasses || (unknown && pass < 60); pass++) {
    unknown = 0;
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      const n = [0, 0, 0, 0];
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const q = a[Math.min(h - 1, Math.max(0, r + j)) * w + Math.min(w - 1, Math.max(0, c + i))];
        if (q !== NONE) n[q]++;
      }
      let best = a[r * w + c];
      if (pass >= L.tidyPasses && best !== NONE) { b[r * w + c] = best; continue; }   // later passes only fill in
      if (best === NONE) { if (n[0] + n[1] + n[2] + n[3] === 0) { b[r * w + c] = NONE; unknown++; continue; } best = 0; }
      for (let q = 0; q < 4; q++) if (n[q] > n[best]) best = q;
      b[r * w + c] = best;
    }
    [a, b] = [b, a];
  }
  for (let i = 0; i < a.length; i++) if (a[i] === NONE) a[i] = KIND.field;
  const grey = Buffer.alloc(w * h), count = [0, 0, 0, 0];
  for (let i = 0; i < grey.length; i++) { grey[i] = a[i] * 50; count[a[i]]++; }
  writeFileSync(here('../public/data/landcover.png'), png(w, h, 1, grey));
  const share = Object.entries(KIND).map(([name, q]) => `${name} ${Math.round((count[q] / grey.length) * 100)}%`).join(', ');
  console.log(`land cover: ${w} x ${h} cells of ${cell} m (${share})`);
  const at = process.argv.indexOf('--preview');
  if (at > 0) {
    const pal = [[171, 152, 112], [106, 138, 69], [58, 85, 48], [125, 117, 80]];
    const rgb = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) rgb.set(pal[a[i]], i * 3);
    for (const pts of world.water) fillPolygon(pts, F.x0, F.z0, cell, w, h, (i) => rgb.set([29, 71, 80], i * 3));
    writeFileSync(process.argv[at + 1], png(w, h, 3, rgb));
  }
  return { x0: F.x0, z0: F.z0, w: w * cell, d: h * cell, cell, kinds: KIND, file: 'landcover.png' };
}

// ---------------------------------------------------------------- heights
async function heights() {
  const G = T.cell, cols = Math.floor(F.w / G) + 1, rows = Math.floor(F.d / G) + 1;
  const dir = new URL('dem/', REF);
  mkdirSync(dir, { recursive: true });
  const name = 'Copernicus_DSM_COG_10_N40_00_E021_00_DEM';
  const file = new URL(`${name}.tif`, dir);
  if (!existsSync(file)) {
    console.log('elevation: downloading the Copernicus DEM tile (about 40 MB)...');
    const res = await fetch(`https://copernicus-dem-30m.s3.amazonaws.com/${name}/${name}.tif`, { headers: AGENT });
    if (!res.ok) throw new Error(`DEM: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const image = await (await fromFile(decodeURIComponent(file.pathname.replace(/^\/([A-Za-z]:)/, '$1')))).getImage();
  const [west, south, east, north] = image.getBoundingBox(), iw = image.getWidth(), ih = image.getHeight();
  const colOf = (lon) => ((lon - west) / (east - west)) * iw - 0.5, rowOf = (lat) => ((north - lat) / (north - south)) * ih - 0.5;
  const a = toLL(F.x0, F.z0), b = toLL(F.x1, F.z1);
  const win = [Math.floor(colOf(a.lon)) - 2, Math.floor(rowOf(a.lat)) - 2, Math.ceil(colOf(b.lon)) + 3, Math.ceil(rowOf(b.lat)) + 3];
  const [dem] = await image.readRasters({ window: win });
  const ww = win[2] - win[0];
  const at = (c, r) => dem[Math.max(0, Math.min(win[3] - win[1] - 1, r)) * ww + Math.max(0, Math.min(ww - 1, c))];
  const raw = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const { lon, lat } = toLL(F.x0 + c * G, F.z0 + r * G);
    const x = colOf(lon) - win[0], y = rowOf(lat) - win[1], ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    raw[r * cols + c] = (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  }
  // smooth away roofs and treetops (box blur, a few passes)
  let h = raw.slice(), tmp = new Float32Array(h.length);
  const R = T.smooth;
  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let s = 0, n = 0;
      for (let k = -R; k <= R; k++) { const cc = c + k; if (cc >= 0 && cc < cols) { s += h[r * cols + cc]; n++; } }
      tmp[r * cols + c] = s / n;
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let s = 0, n = 0;
      for (let k = -R; k <= R; k++) { const rr = r + k; if (rr >= 0 && rr < rows) { s += tmp[rr * cols + c]; n++; } }
      h[r * cols + c] = s / n;
    }
  }
  // the lake: its level is the median of the raw heights inside the mapped outline
  const lake = new Uint8Array(cols * rows), inLake = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = F.x0 + c * G, z = F.z0 + r * G;
    if (world.water.some((pts) => pointInPolygon(x, z, pts))) { lake[r * cols + c] = 1; inLake.push(raw[r * cols + c]); }
  }
  inLake.sort((p, q) => p - q);
  const level = inLake.length ? inLake[inLake.length >> 1] : Math.min(...raw);
  // distance from each point to the shore (the lake outline's edges, sorted into 50 m buckets)
  const [near, far] = T.flatShore, BK = 50, buckets = new Map();
  for (const pts of world.water) for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
    for (let cx = Math.floor(Math.min(ax, bx) / BK); cx <= Math.floor(Math.max(ax, bx) / BK); cx++)
      for (let cz = Math.floor(Math.min(az, bz) / BK); cz <= Math.floor(Math.max(az, bz) / BK); cz++) {
        const k = cx + ',' + cz;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push([ax, az, bx, bz]);
      }
  }
  const toShore = (x, z) => {
    let best = Infinity;
    const R = Math.ceil(far / BK);
    for (let cx = Math.floor(x / BK) - R; cx <= Math.floor(x / BK) + R; cx++) for (let cz = Math.floor(z / BK) - R; cz <= Math.floor(z / BK) + R; cz++)
      for (const [ax, az, bx, bz] of buckets.get(cx + ',' + cz) ?? []) {
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
    return best;
  };
  const bin = new Int16Array(cols * rows);
  let top = 0;
  for (let i = 0; i < bin.length; i++) {
    let above = lake[i] ? T.bank : Math.max(T.bank, (h[i] - level) * T.exaggerate);
    // the lakeside is level: flat at bank height near the water, rising to the real ground further in
    if (!lake[i] && above > T.bank) {
      const d = toShore(F.x0 + (i % cols) * G, F.z0 + Math.floor(i / cols) * G);
      if (d < far) { const t = Math.max(0, (d - near) / (far - near)), e = t * t * (3 - 2 * t); above = T.bank + (above - T.bank) * e; }
    }
    top = Math.max(top, above);
    bin[i] = Math.round(above * 10);
  }
  writeFileSync(here('../public/data/terrain.bin'), Buffer.from(bin.buffer));
  console.log(`elevation: ${cols} x ${rows} points every ${G} m, lake level ${level.toFixed(1)} m, highest point ${top.toFixed(0)} m above the lake`);
  return { x0: F.x0, z0: F.z0, cell: G, cols, rows, scale: 0.1, lakeLevel: +level.toFixed(1), file: 'terrain.bin' };
}

const meta = { heights: await heights(), landcover: landcover(await satellite()),
  credit: 'Land cover from Sentinel-2 cloudless 2024 by EOX IT Services GmbH (contains modified Copernicus Sentinel data); Copernicus DEM GLO-30' };
writeFileSync(here('../public/data/terrain.json'), JSON.stringify(meta, null, 2));
console.log('wrote public/data/landcover.png, terrain.bin, terrain.json');
