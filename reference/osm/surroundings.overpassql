[out:json][timeout:180];
(
  nwr["natural"~"^(water|wood|scrub|heath|grassland)$"](40.465,21.185,40.570,21.345);
  nwr["landuse"~"^(forest|grass|meadow|farmland|orchard|vineyard)$"](40.465,21.185,40.570,21.345);
);
out body geom;
