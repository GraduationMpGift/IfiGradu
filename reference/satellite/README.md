# Sentinel-2 cloudless tiles: Kastoria

`tiles/` caches the satellite tiles used by `city/tools/terrain.mjs` (`npm run terrain`), which sorts
their colours into land cover (fields, grass, woods, scrub) as `city/public/data/landcover.png`. They can be deleted: the tool downloads them again.

- Source: Sentinel-2 cloudless 2024 (`s2cloudless-2024_3857`, zoom 15) - https://s2maps.eu by EOX IT
  Services GmbH (contains modified Copernicus Sentinel data 2024)
- Licence: CC BY-NC-SA 4.0 (non-commercial; the page credits EOX and Copernicus)
