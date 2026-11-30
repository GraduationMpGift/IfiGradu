// The parts of Kastoria that are built, as boxes of latitude and longitude. The grid squares are
// the 500 m squares of reference/osm/kastoria_city_map.svg (columns A.. from longitude 21.235,
// rows 1.. from latitude 40.548). Shared by the bake script and the page.
const LON0 = 21.235, LAT0 = 40.548, M_LON = 84625, M_LAT = 111320, CELL = 500;

// The box covering grid squares from `a` to `b`, for example square('E6', 'F7').
function square(a, b) {
  const col = (s) => s.charCodeAt(0) - 65, row = (s) => Number(s.slice(1)) - 1;
  const c0 = Math.min(col(a), col(b)), c1 = Math.max(col(a), col(b)) + 1;
  const r0 = Math.min(row(a), row(b)), r1 = Math.max(row(a), row(b)) + 1;
  return {
    west: LON0 + (c0 * CELL) / M_LON, east: LON0 + (c1 * CELL) / M_LON,
    north: LAT0 - (r0 * CELL) / M_LAT, south: LAT0 - (r1 * CELL) / M_LAT
  };
}

export const AREAS = {
  kastoria: { name: 'Καστοριά', squares: 'B5–K10', box: square('B5', 'K10') }   // 4.5 x 3 km: the town, the peninsula, the university
};

// Tags kept from OpenStreetMap: the same filter for the bake, a live Overpass fetch and dropped files.
export function wanted(tags = {}) {
  return !!(
    tags.building || tags.highway || tags.waterway ||
    ['water', 'coastline', 'tree', 'wood', 'scrub', 'heath', 'grassland'].includes(tags.natural) ||
    ['grass', 'forest', 'residential', 'meadow', 'farmland', 'orchard', 'vineyard'].includes(tags.landuse) ||
    ['park', 'garden', 'pitch'].includes(tags.leisure) ||
    tags.amenity === 'parking' || tags.man_made === 'pier'
  );
}

// The Overpass query for one box (used by the live fetch in dev).
export function overpassQuery({ south, west, north, east }) {
  const b = `(${south},${west},${north},${east})`;
  return `[out:json][timeout:90];
(
  nwr["building"]${b};
  way["highway"]${b};
  nwr["natural"~"^(water|coastline|tree|wood|scrub|heath|grassland)$"]${b};
  way["waterway"]${b};
  nwr["landuse"~"^(grass|forest|residential|meadow|farmland|orchard|vineyard)$"]${b};
  nwr["leisure"~"^(park|garden|pitch)$"]${b};
  nwr["amenity"="parking"]${b};
);
out body geom;`;
}
