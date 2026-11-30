// Surface colours that change with the mood. A material is registered with a key; its colour for
// each mood is CONFIG.surfaces[mood][key]. Switching day and night recolours them all at once.
import { CONFIG } from './config.js';

const list = [];

// Register a material (or one of its colour uniforms) under a key; returns the material.
export function tint(material, key, uniform = null) {
  list.push({ material, key, uniform });
  const c = CONFIG.surfaces.night[key];
  if (c) { if (uniform) uniform.value.set(c); else material.color.set(c); }
  return material;
}

export function applyTints(mood) {
  const S = CONFIG.surfaces[mood];
  for (const { material, key, uniform } of list) {
    const c = S[key];
    if (!c) continue;
    if (uniform) uniform.value.set(c); else material.color.set(c);
  }
}

// Forget everything registered (when a map is rebuilt).
export function clearTints() { list.length = 0; }
