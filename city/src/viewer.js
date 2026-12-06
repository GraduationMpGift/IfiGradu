// The memory window: a card with a title, a short text and polaroids spread out on it. A click on
// a polaroid (or the arrows) lifts it up big, to look at closely; the arrows go to the next one.
// A memory with more photos than fit on the card (CONFIG.memories.perPage) shows them a few at a
// time: the card's arrows turn to the next few, and dots under them say which.
// Photos and videos are found by name in the memory's folder: 1, 2, 3 ... with any picture or video
// ending, so swapping a .jpg for an .mp4 needs no other change. Videos play silent, in a loop.
import { CONFIG } from './config.js';

const ENDINGS = ['mp4', 'webm', 'mov', 'jpg', 'jpeg', 'png', 'webp', 'gif'];
let root, card, inspect, current = null, index = 0, page = 0;
const perPage = () => Math.max(1, CONFIG.memories.perPage ?? 3);
const pages = () => Math.ceil(current.items.length / perPage());

// The first file named n.<ending> in dir that the server really has (a missing file in the dev
// server comes back as the page itself, so the type is checked too). The server is always asked
// (no-cache) and the file's version goes on its address, so a replaced photo shows at once instead
// of the copy the browser kept (GitHub Pages lets browsers keep files for 10 minutes).
async function find(dir, n) {
  const names = ENDINGS.flatMap((e) => [`${n}.${e}`, `${n}.${e.toUpperCase()}`]);
  const found = await Promise.all(names.map((name) => fetch(dir + name, { method: 'HEAD', cache: 'no-cache' })
    .then((r) => {
      const type = r.headers.get('content-type') ?? '';
      if (!r.ok || !/^(image|video)\//.test(type)) return null;
      return { type, v: (r.headers.get('etag') ?? r.headers.get('last-modified') ?? '').replace(/[^\w.-]/g, '') };
    })
    .catch(() => null)));
  const i = found.findIndex(Boolean);
  if (i < 0) return null;
  return { src: dir + names[i] + (found[i].v ? `?v=${found[i].v}` : ''), video: found[i].type.startsWith('video/') };
}

function el(tag, cls, parent, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}
function media(item) {
  if (!item) { const e = el('div', 'missing', null, '?'); return e; }
  if (item.video) {
    const v = el('video');
    Object.assign(v, { src: item.src, muted: true, loop: true, autoplay: true, playsInline: true, preload: 'auto' });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.play?.().catch(() => {});
    return v;
  }
  const img = el('img'); img.src = item.src; img.alt = ''; img.draggable = false;
  return img;
}

function build() {
  root = el('div', '', document.body);
  root.id = 'memory'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
  card = el('div', 'card', root);
  inspect = el('div', 'inspect', root);
  inspect.hidden = true;
  root.addEventListener('click', (e) => {
    if (e.target === root) close();
    else if (e.target === inspect) showInspect(-1);
  });
  window.addEventListener('keydown', (e) => {
    if (root.hidden) return;
    if (e.key === 'Escape') { if (!inspect.hidden) showInspect(-1); else close(); }
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    e.stopPropagation();
  }, true);
}

function close() {
  root.hidden = true; inspect.hidden = true;
  for (const v of root.querySelectorAll('video')) v.pause();
  card.replaceChildren(); inspect.replaceChildren();
  current = null;
}

// arrows: on the card they turn to the next few polaroids (or, when all fit, open the first one);
// up close they go round all of them
function step(d) {
  if (!current) return;
  const n = current.items.length;
  if (!n) return;                                            // a text-only memory has nothing to step through
  if (!inspect.hidden) showInspect((index + d + n) % n);
  else if (pages() > 1) showPage((page + d + pages()) % pages());
  else showInspect(d > 0 ? 0 : n - 1);
}

// the polaroids of page p on the card, with a dot per page under them when there is more than one
function showPage(p) {
  page = p;
  const { items, captions, row, dots } = current;
  for (const v of row.querySelectorAll('video')) v.pause();
  row.replaceChildren();
  const first = p * perPage();
  items.slice(first, first + perPage()).forEach((item, k) => {
    const i = first + k;
    const fig = el('figure', 'polaroid', row);
    fig.style.setProperty('--tilt', `${[-7, 2.5, 8, -4, 5][i % 5]}deg`);
    fig.style.setProperty('--delay', `${0.08 + k * 0.12}s`);
    el('div', 'photo', fig).appendChild(media(item));
    el('figcaption', '', fig, captions[i] ?? '');
    fig.addEventListener('click', () => showInspect(i));
  });
  dots.replaceChildren();
  dots.hidden = pages() < 2;
  for (let k = 0; k < pages(); k++) el('span', k === p ? 'on' : '', dots);
}

function arrows(parent) {
  const prev = el('button', 'arrow prev', parent, '‹'), next = el('button', 'arrow next', parent, '›');
  prev.setAttribute('aria-label', 'previous'); next.setAttribute('aria-label', 'next');
  prev.addEventListener('click', (e) => { e.stopPropagation(); step(-1); });
  next.addEventListener('click', (e) => { e.stopPropagation(); step(1); });
}

// i < 0 goes back to the card
function showInspect(i) {
  for (const v of inspect.querySelectorAll('video')) v.pause();
  inspect.replaceChildren();
  if (i < 0) {
    inspect.hidden = true;
    const p = Math.floor(index / perPage());                 // back on the card at the page of the last photo seen
    if (p !== page) showPage(p);
    return;
  }
  index = i;
  const { items, captions } = current;
  const big = el('figure', 'polaroid big', inspect);
  big.style.setProperty('--tilt', `${[-2, 1.5, -1, 2][i % 4]}deg`);
  el('div', 'photo', big).appendChild(media(items[i]));
  el('figcaption', '', big, captions[i] ?? '');
  arrows(inspect);
  el('div', 'count', inspect, `${i + 1} / ${items.length}`);
  const back = el('button', 'close', inspect, '✕');
  back.setAttribute('aria-label', 'back');
  back.addEventListener('click', (e) => { e.stopPropagation(); showInspect(-1); });
  inspect.hidden = false;
}

// Open the memory in folder dir (ending in /); photo (1, 2, ...) opens that polaroid up close.
export async function openMemory(dir, photo = 0) {
  if (!root) build();
  close();
  root.hidden = false;
  card.replaceChildren(el('p', 'loading', null, '…'));
  let info = {};
  try { const r = await fetch(dir + 'memory.json', { cache: 'no-cache' }); if (r.ok) info = await r.json(); } catch { /* no text: just the pictures */ }
  const count = info.count ?? CONFIG.memories.polaroids;
  const items = await Promise.all(Array.from({ length: count }, (_, k) => find(dir, k + 1)));
  if (root.hidden) return;                                   // closed while loading
  current = { items, captions: info.captions ?? [] };
  card.replaceChildren();
  card.classList.toggle('note', !items.length);             // "count": 0 = only the text, in the middle
  const shut = el('button', 'close', card, '✕');
  shut.setAttribute('aria-label', 'close');
  shut.addEventListener('click', close);
  if (info.title) el('h2', 'title', card, info.title);
  if (info.text) el('p', 'text', card, info.text);
  if (!items.length) { shut.focus(); return; }
  current.row = el('div', 'polaroids', card);
  current.dots = el('div', 'dots', card);
  showPage(0);
  arrows(card);
  shut.focus();
  if (photo > 0) showInspect(Math.min(photo, items.length) - 1);
}

export function memoryOpen() { return !!root && !root.hidden; }
