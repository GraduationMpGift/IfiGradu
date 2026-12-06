// The memory spots: a little yellow "!" floating over each one, bobbing slowly up and down, with a
// soft shadow on the ground. A click opens the memory (viewer.js). The spots are listed in
// public/memories/spots.json ({ folder, x, z }: x and z are the map coordinates the mouse shows);
// each folder holds memory.json and the pictures. Spots already opened look a little softer.
// The marks are drawn over the picture (not in it), so they stay crisp and the same size at any zoom.
// spots.json can name one "graduation" memory that stays locked (a grey mark) until "after" other
// memories have been opened; ?unlock=1 in the address opens it anyway, for testing.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { openMemory } from './viewer.js';

const BASE = import.meta.env.BASE_URL + 'memories/';

// The "!" as pixel art: rows of the picture, '.' empty, 'o' outline, 'y' yellow, 'd' shade, 'w' shine.
const BANG = [
  '..ooo..',
  '.owydo.',
  '.owydo.',
  '.oyydo.',
  '.oyydo.',
  '.oyydo.',
  '..oyo..',
  '..oyo..',
  '..odo..',
  '...o...',
  '.......',
  '..ooo..',
  '.owydo.',
  '.oyddo.',
  '..ooo..'
];
function bangPicture() {
  const C = CONFIG.memories.colours, w = BANG[0].length, h = BANG.length, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  BANG.forEach((row, y) => [...row].forEach((ch, x) => {
    const col = { o: C.outline, y: C.yellow, d: C.shade, w: C.shine }[ch];
    if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
  }));
  return c.toDataURL();
}

function loadSeen() { try { return new Set(JSON.parse(localStorage.getItem('kastoria.seen') ?? '[]')); } catch { return new Set(); } }
function saveSeen(seen) { try { localStorage.setItem('kastoria.seen', JSON.stringify([...seen])); } catch { /* private window: fine */ } }

function el(tag, cls, parent) { const e = document.createElement(tag); if (cls) e.className = cls; parent?.appendChild(e); return e; }

export function createMemorySpots() {
  const layer = document.createElement('div');
  layer.id = 'spots';
  document.body.insertBefore(layer, document.getElementById('ui'));
  const picture = bangPicture(), seen = loadSeen(), v = new THREE.Vector3(), up = new THREE.Vector3();
  let spots = [], heightAt = () => 0, grad = null;
  const toast = el('div', '', document.body);
  toast.id = 'toast'; toast.hidden = true;
  let toastTimer = 0;
  const say = (text) => {
    toast.textContent = text; toast.hidden = false;
    toast.classList.remove('show'); void toast.offsetWidth; toast.classList.add('show');   // restart the pop
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 3800);
  };
  // how many other memories still have to be found before the graduation opens (0: open)
  const unlockAll = new URLSearchParams(location.search).get('unlock') === '1';
  const missing = () => {
    if (!grad || unlockAll) return 0;
    const found = spots.filter((s) => s.folder !== grad.folder && seen.has(s.folder)).length;
    return Math.max(0, grad.after - found);
  };
  const showLock = () => spots.find((s) => s.folder === grad?.folder)?.el.classList.toggle('locked', missing() > 0);
  const open = (folder, photo = 0) => {
    const left = missing();
    if (folder === grad?.folder && left > 0) {
      say(left === 1 ? '🔒 Βρες πρώτα ακόμα 1 ανάμνηση' : `🔒 Βρες πρώτα ακόμα ${left} αναμνήσεις`);
      return;
    }
    openMemory(`${BASE}${folder}/`, photo);
    seen.add(folder); saveSeen(seen);
    spots.find((s) => s.folder === folder)?.el.classList.add('seen');
    if (left > 0 && missing() === 0) say('🎓 Η αποφοίτηση ξεκλείδωσε!');
    showLock();
  };

  fetch(BASE + 'spots.json', { cache: 'no-cache' }).then((r) => r.json()).then((list) => {
    spots = (list.spots ?? []).map((s, i) => {
      const el = document.createElement('button');
      el.className = 'spot' + (seen.has(s.folder) ? ' seen' : '');
      el.setAttribute('aria-label', 'memory');
      el.style.setProperty('--delay', `${-((i * 0.37) % 1) * 2.6}s`);   // not all bobbing together
      el.innerHTML = '<span class="shadow"></span><img alt="" draggable="false">';
      el.querySelector('img').src = picture;
      el.addEventListener('click', () => open(s.folder));
      layer.appendChild(el);
      return { ...s, el };
    });
    grad = list.graduation?.folder ? { folder: String(list.graduation.folder), after: +list.graduation.after || 0 } : null;
    showLock();
  }).catch((e) => console.warn('No memory spots:', e.message));

  return {
    open,
    setGround(f) { heightAt = f; },
    // each frame: put every mark over its spot on the screen (k: 0 farthest zoom .. 1 closest)
    update(camera, k) {
      const W = innerWidth, H = innerHeight, [s0, s1] = CONFIG.memories.scale;
      layer.style.setProperty('--size', (s0 + (s1 - s0) * k).toFixed(2));
      for (const s of spots) {
        const y = heightAt(s.x, s.z);
        v.set(s.x, y, s.z).project(camera);
        up.set(s.x, y + CONFIG.memories.lift, s.z).project(camera);   // the mark floats this high over its spot
        const on = Math.abs(v.x) < 1.1 && v.y > -1.1 && up.y < 1.1;
        s.el.hidden = !on;
        if (on) {
          s.el.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px)`;
          s.el.style.setProperty('--lift', `${((up.y - v.y) / 2) * H}px`);
        }
      }
    }
  };
}
