// The little music player in the top right corner. It plays every .mp3 in the city/music folder, in
// name order (put "01 ", "02 " in front of the names to choose the order). The name shown is the file
// name without ".mp3". The album cover is the first picture in the same folder (cover.jpg, cover.png...).
// Vite finds the files when it starts, so after adding songs reload the page (or restart "npm run dev").
// Browsers only play sound after a click, so it starts paused; the volume is remembered.

const songs = Object.entries(import.meta.glob('../music/*.{mp3,MP3,Mp3}', { eager: true, import: 'default' }))
  .map(([path, url]) => ({ url, name: decodeURIComponent(path.split('/').pop().replace(/\.mp3$/i, '')) }))
  .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
const covers = Object.entries(import.meta.glob('../music/*.{jpg,jpeg,png,webp,gif,JPG,JPEG,PNG,WEBP,GIF}', { eager: true, import: 'default' }))
  .sort(([a], [b]) => (/\/cover\./i.test(b) ? 1 : 0) - (/\/cover\./i.test(a) ? 1 : 0) || a.localeCompare(b));

const time = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
function load(key, fallback) { try { const v = parseFloat(localStorage.getItem(key)); return Number.isFinite(v) ? v : fallback; } catch { return fallback; } }
function save(key, v) { try { localStorage.setItem(key, String(v)); } catch { /* private window: fine */ } }

// the songs in the contributors window, made from the same list, so the credits always match the player
function creditSongs() {
  const dd = document.getElementById('songs');
  if (!dd) return;
  if (!songs.length) { dd.textContent = 'No songs.'; return; }
  const list = document.createElement('ul');
  for (const s of songs) { const li = document.createElement('li'); li.textContent = s.name.replace(/^\d+[\s._-]+/, ''); list.appendChild(li); }
  const note = document.createElement('span');
  note.textContent = 'All songs © their artists and rights holders. Played here only as a non-commercial gift; this site is not connected with them.';
  dd.replaceChildren(list, note);
}

export function createMusicPlayer() {
  creditSongs();
  const el = document.createElement('div');
  el.id = 'music';
  el.innerHTML = `
    <button class="cover" aria-label="open the music player">${covers.length ? '<img alt="" draggable="false">' : '<span>♫</span>'}<b class="badge">▶</b></button>
    <div class="body">
      <div class="top"><div class="name"><span></span></div><button class="fold" aria-label="close the music player">✕</button></div>
      <div class="seek"><span class="now">0:00</span><input type="range" class="pos" min="0" max="1000" value="0" aria-label="position in the song"><span class="len">0:00</span></div>
      <div class="row">
        <button class="prev" aria-label="previous song">⏮</button>
        <button class="play" aria-label="play">▶</button>
        <button class="next" aria-label="next song">⏭</button>
        <button class="mute" aria-label="mute">🔊</button>
        <input type="range" class="vol" min="0" max="100" aria-label="volume">
      </div>
    </div>`;
  document.body.appendChild(el);
  if (covers.length) el.querySelector('.cover img').src = covers[0][1];

  // On a phone the player is folded into just the cover in the corner, so it does not hide the map;
  // a tap on the cover opens the whole player (with bigger buttons), the ✕ folds it again.
  const phone = matchMedia('(max-width: 600px)');
  const fold = (open) => { el.classList.toggle('open', open); };
  const fit = () => { el.classList.toggle('phone', phone.matches); if (!phone.matches) fold(false); };
  phone.addEventListener('change', fit);
  fit();
  el.querySelector('.cover').addEventListener('click', () => { if (phone.matches) fold(!el.classList.contains('open')); });
  el.querySelector('.fold').addEventListener('click', () => fold(false));

  const $ = (s) => el.querySelector(s);
  const name = $('.name span'), pos = $('.pos'), now = $('.now'), len = $('.len'), play = $('.play'), mute = $('.mute'), vol = $('.vol');
  const badge = $('.badge'), audio = new Audio();
  audio.preload = 'metadata';
  let index = 0, dragging = false;

  // the volume: a slider 0..100, remembered between visits
  audio.volume = Math.max(0, Math.min(1, load('kastoria.volume', 0.6)));
  vol.value = Math.round(audio.volume * 100);
  const showVolume = () => {
    const v = audio.muted ? 0 : audio.volume;
    mute.textContent = v === 0 ? '🔇' : v < 0.5 ? '🔉' : '🔊';
    vol.style.setProperty('--fill', `${v * 100}%`);
  };
  vol.addEventListener('input', () => { audio.volume = vol.value / 100; audio.muted = false; save('kastoria.volume', audio.volume); showVolume(); });
  mute.addEventListener('click', () => { audio.muted = !audio.muted; showVolume(); });
  showVolume();

  if (!songs.length) {
    el.classList.add('empty');
    name.textContent = 'No songs yet: put .mp3 files in city/music';
    el.querySelectorAll('.row button, input').forEach((b) => { b.disabled = true; });
    return;
  }

  function pick(i, start) {
    index = (i + songs.length) % songs.length;
    audio.src = songs[index].url;
    name.textContent = songs[index].name;
    name.parentElement.title = songs[index].name;
    pos.value = 0; now.textContent = '0:00'; len.textContent = '0:00';
    pos.style.setProperty('--fill', '0%');
    scroll();
    if (start) audio.play().catch(() => {});
  }
  // a long name slides slowly back and forth so all of it can be read
  function scroll() {
    name.classList.remove('long');
    requestAnimationFrame(() => {
      const extra = name.scrollWidth - name.parentElement.clientWidth;
      if (extra > 0) { name.style.setProperty('--shift', `${-extra}px`); name.style.setProperty('--speed', `${4 + extra / 25}s`); name.classList.add('long'); }
    });
  }

  play.addEventListener('click', () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()));
  $('.prev').addEventListener('click', () => {
    if (audio.currentTime > 3) audio.currentTime = 0;    // like most players: first back to the start of the song
    else pick(index - 1, !audio.paused);
  });
  $('.next').addEventListener('click', () => pick(index + 1, !audio.paused));
  audio.addEventListener('ended', () => pick(index + 1, true));
  audio.addEventListener('play', () => { play.textContent = '⏸'; play.setAttribute('aria-label', 'pause'); el.classList.add('playing'); badge.textContent = '♫'; });
  audio.addEventListener('pause', () => { play.textContent = '▶'; play.setAttribute('aria-label', 'play'); el.classList.remove('playing'); badge.textContent = '▶'; });
  audio.addEventListener('error', () => { name.textContent = `${songs[index].name} (cannot play)`; });

  // the position: follows the song, and can be dragged to any point of it
  const showPosition = (t) => {
    const d = audio.duration;
    now.textContent = time(t);
    if (Number.isFinite(d) && d > 0) { if (!dragging) pos.value = Math.round((t / d) * 1000); pos.style.setProperty('--fill', `${(t / d) * 100}%`); }
  };
  audio.addEventListener('loadedmetadata', () => { len.textContent = time(audio.duration); showPosition(audio.currentTime); });
  audio.addEventListener('timeupdate', () => { if (!dragging) showPosition(audio.currentTime); });
  pos.addEventListener('pointerdown', () => { dragging = true; });
  pos.addEventListener('input', () => {
    const d = audio.duration;
    if (!Number.isFinite(d)) return;
    const t = (pos.value / 1000) * d;
    showPosition(t);
    if (!dragging) audio.currentTime = t;                // keyboard arrows on the slider
  });
  pos.addEventListener('change', () => {
    dragging = false;
    if (Number.isFinite(audio.duration)) audio.currentTime = (pos.value / 1000) * audio.duration;
  });

  // keys pressed on the player (arrows on a slider, space on a button) must not turn or zoom the map
  el.addEventListener('keydown', (e) => e.stopPropagation());
  addEventListener('resize', scroll);

  pick(0, false);
}
