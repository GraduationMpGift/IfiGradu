// Seeded randomness, so the city looks the same on every load.

// A generator of numbers in [0, 1) from a seed (mulberry32).
export function rng(seed) {
  let a = Math.floor(seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One stable number in [0, 1) for an id (an OpenStreetMap id can be larger than 2^32).
export function hash01(id, salt = 0) {
  let h = 2166136261 ^ salt;
  const s = String(id);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return rng(h)();
}

export const pick = (list, r) => list[Math.floor(r * list.length) % list.length];
