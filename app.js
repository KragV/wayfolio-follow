'use strict';

// Public by design: the project address and the public key only allow calling the read function.
// What a person can see depends entirely on the secret in the link (the part after #).
const SUPABASE_URL = 'https://yyrbkdavdomoyylnapjz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_s7aUKv01r2OiC1EUEZmwmQ_61IHf03g';
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const REFRESH_MS = 60000;

// ---------- text ----------
const T = {
  en: {
    stop1: '1 stop', stops: n => `${n} stops`, play: '▶ Play trip', stopPlay: '⏹ Stop',
    loading: 'Loading the trip…', noLink: 'This page needs a trip link. Ask the traveler to send it again.',
    notFound: 'This link does not work. It may have changed, so ask the traveler for a new one.',
    offline: 'Could not load the trip. Check your connection.', empty: 'No stops yet. Check back soon!',
    updated: 'Updated', ago: { now: 'just now', min: n => `${n} min ago`, h: n => `${n} h ago`, d: n => `${n} d ago` },
    arrived: 'Arrived', by: 'by', from: 'from', photos: 'Photos', noPhotos: 'No photos here yet.',
    modes: { WALK: 'Walk', BIKE: 'Bike', CAR: 'Car', BUS: 'Bus', TRAIN: 'Train', PLANE: 'Plane', BOAT: 'Boat', OTHER: 'Other' },
    start: 'Where it all began', openApp: 'Open in the app',
  },
  fr: {
    stop1: '1 étape', stops: n => `${n} étapes`, play: '▶ Revoir le voyage', stopPlay: '⏹ Arrêter',
    loading: 'Chargement du voyage…', noLink: 'Cette page a besoin d’un lien de voyage. Demande-le à la personne qui voyage.',
    notFound: 'Ce lien ne fonctionne pas. Il a peut-être changé, demande-en un nouveau.',
    offline: 'Impossible de charger le voyage. Vérifie ta connexion.', empty: 'Pas encore d’étape. Reviens bientôt !',
    updated: 'Mis à jour', ago: { now: 'à l’instant', min: n => `il y a ${n} min`, h: n => `il y a ${n} h`, d: n => `il y a ${n} j` },
    arrived: 'Arrivée', by: 'en', from: 'depuis', photos: 'Photos', noPhotos: 'Pas encore de photos ici.',
    modes: { WALK: 'Marche', BIKE: 'Vélo', CAR: 'Voiture', BUS: 'Bus', TRAIN: 'Train', PLANE: 'Avion', BOAT: 'Bateau', OTHER: 'Autre' },
    start: 'Là où tout a commencé', openApp: 'Ouvrir dans l’appli',
  },
};
const lang = (navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';
const L = T[lang];
document.documentElement.lang = lang;

// ---------- route look (same as the app) ----------
const MODES = {
  WALK:  { emoji: '🚶', color: '#7FA874', width: 4.5, dash: [0.1, 2.2] },
  BIKE:  { emoji: '🚲', color: '#4FA36B', width: 4,   dash: [2, 1.6] },
  CAR:   { emoji: '🚗', color: '#E8743B', width: 5 },
  BUS:   { emoji: '🚌', color: '#4A90D9', width: 5 },
  TRAIN: { emoji: '🚆', color: '#7B5EA7', width: 6, ties: true },
  PLANE: { emoji: '✈️', color: '#E0527A', width: 3,   dash: [2.5, 2.5] },
  BOAT:  { emoji: '⛴️', color: '#1FA3A3', width: 4.5, dash: [1, 1.8] },
  OTHER: { emoji: '🧭', color: '#8C8C8C', width: 3.5, dash: [2, 2] },
};
const BEND = { WALK: .05, BIKE: .08, CAR: .06, BUS: .07, TRAIN: .04, PLANE: .22, BOAT: .10, OTHER: 0 };
const modeOf = m => (MODES[m] ? m : 'OTHER');

// ---------- geometry ----------
function haversineKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
function curve(a, b, bend, steps = 48) {
  const dLat = b.lat - a.lat, dLon = b.lon - a.lon;
  const cLat = (a.lat + b.lat) / 2 + dLon * bend, cLon = (a.lon + b.lon) / 2 - dLat * bend;
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([u * u * a.lon + 2 * u * t * cLon + t * t * b.lon, u * u * a.lat + 2 * u * t * cLat + t * t * b.lat]);
  }
  return out; // [lon, lat] pairs
}
function truncate(path, frac) {
  const exact = frac * (path.length - 1), n = Math.floor(exact), part = path.slice(0, n + 1);
  if (n < path.length - 1) {
    const f = exact - n, a = path[n], b = path[n + 1];
    part.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return part;
}
const ease = t => t * t * (3 - 2 * t);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- state ----------
const $ = id => document.getElementById(id);
const token = decodeURIComponent(location.hash.replace(/^#/, '')).trim();
let map, trip = null, updatedAt = null;
let stopMarkers = [], badgeMarkers = [], polMarkers = [], vehicle = null;
let playing = false, cancelPlay = false;

function showStatus(text, toast = false) {
  const s = $('status');
  s.textContent = text; s.className = 'card' + (toast ? ' toast' : ''); s.hidden = false;
  if (toast) setTimeout(() => { if (s.textContent === text) s.hidden = true; }, 4000);
}
const hideStatus = () => { $('status').hidden = true; };

// ---------- data ----------
async function fetchTrip() {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/follow_trip`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_follow: token }),
  });
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json(); // null when the link is wrong
}

function buildTrip(row) {
  const d = row.data || {};
  const stops = (d.stops || []).map(s => ({
    id: s.id, name: s.name, lat: s.lat, lon: s.lon, date: s.date,
    mode: modeOf(s.mode || 'OTHER'), note: s.note || '', routeNote: s.routeNote || '',
  }));
  const photos = (d.photos || []).map(p => ({
    id: p.id, stopId: p.stopId, legId: p.legId, caption: p.caption || '',
    url: p.path ? `${SUPABASE_URL}/storage/v1/object/public/photos/${p.path}` : null,
    emoji: p.emoji || '🖼️', tint: p.tint,
  }));
  const legs = stops.slice(1).map((b, i) => {
    const a = stops[i];
    return { id: 'leg-' + b.id, from: a, to: b, mode: b.mode, path: curve(a, b, BEND[b.mode]) };
  });
  let km = 0;
  legs.forEach(l => { km += haversineKm(l.from, l.to); });
  return { id: row.id, title: row.title, stops, photos, legs, km };
}

const photosOfStop = id => trip.photos.filter(p => p.stopId === id);
const photosOfLeg = id => trip.photos.filter(p => p.legId === id);

// ---------- header ----------
function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return L.ago.now;
  if (s < 3600) return L.ago.min(Math.round(s / 60));
  if (s < 86400) return L.ago.h(Math.round(s / 3600));
  return L.ago.d(Math.round(s / 86400));
}
function renderHeader() {
  $('title').textContent = trip.title;
  const count = trip.stops.length === 1 ? L.stop1 : L.stops(trip.stops.length);
  const km = Math.round(trip.km).toLocaleString(lang);
  $('meta').textContent = `${count} · ${km} km · ${L.updated} ${timeAgo(updatedAt)}`;
  document.title = trip.title + ' · Wayfolio';
  $('header').hidden = false;
  const canPlay = trip.stops.length >= 2;
  $('play').hidden = !canPlay;
  $('play').textContent = playing ? L.stopPlay : L.play;
  $('play').classList.toggle('running', playing);
}

// ---------- map layers ----------
function legFeatures(legs, partial) {
  const f = legs.map(l => ({ type: 'Feature', properties: { mode: l.mode }, geometry: { type: 'LineString', coordinates: l.path } }));
  if (partial) f.push({ type: 'Feature', properties: { mode: partial.mode }, geometry: { type: 'LineString', coordinates: partial.path } });
  return { type: 'FeatureCollection', features: f };
}
function addRouteLayers() {
  map.addSource('legs', { type: 'geojson', data: legFeatures([]) });
  for (const [mode, s] of Object.entries(MODES)) {
    const filter = ['==', ['get', 'mode'], mode];
    const paint = { 'line-color': s.color, 'line-width': s.width };
    if (s.dash) paint['line-dasharray'] = s.dash;
    map.addLayer({ id: 'leg-' + mode, type: 'line', source: 'legs', filter, paint, layout: { 'line-cap': 'round', 'line-join': 'round' } });
    if (s.ties) {
      map.addLayer({ id: 'leg-' + mode + '-ties', type: 'line', source: 'legs', filter,
        paint: { 'line-color': '#fff', 'line-width': s.width * 0.55, 'line-dasharray': [0.3, 2.2] } });
    }
  }
}

// ---------- markers ----------
const POL_SLOTS = [{ ox: -36, oy: -44, tilt: -5 }, { ox: 36, oy: -44, tilt: 5 }, { ox: 0, oy: -76, tilt: 0 }];
const scaleAt = z => (z <= 5 ? 0.55 : z >= 12 ? 1 : z <= 9 ? 0.55 + (z - 5) / 4 * 0.30 : 0.85 + (z - 9) / 3 * 0.15);

function clearMarkers() {
  [...stopMarkers, ...badgeMarkers, ...polMarkers].forEach(m => m.marker.remove());
  stopMarkers = []; badgeMarkers = []; polMarkers = [];
  if (vehicle) { vehicle.remove(); vehicle = null; }
}
function buildMarkers() {
  clearMarkers();
  trip.stops.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'stop-marker';
    const dot = document.createElement('div'); dot.className = 'dot';
    const label = document.createElement('div'); label.className = 'label'; label.textContent = s.name;
    el.append(dot, label);
    el.addEventListener('click', e => { e.stopPropagation(); openStop(s); });
    const marker = new maplibregl.Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(map);
    stopMarkers.push({ marker, el, index: i });

    photosOfStop(s.id).slice(0, 3).forEach((p, slot) => {
      const wrap = document.createElement('div'); wrap.className = 'pol-wrap';
      const pol = document.createElement('div'); pol.className = 'pol';
      const o = POL_SLOTS[slot];
      pol.style.setProperty('--ox', o.ox); pol.style.setProperty('--oy', o.oy); pol.style.setProperty('--tilt', o.tilt + 'deg');
      const img = document.createElement('div'); img.className = 'img';
      if (p.url) img.style.backgroundImage = `url("${p.url}")`;
      else { img.style.background = '#' + ((Number(p.tint) || 0xF9D5B8) & 0xFFFFFF).toString(16).padStart(6, '0'); img.textContent = p.emoji; }
      pol.append(img); wrap.append(pol);
      pol.addEventListener('click', e => { e.stopPropagation(); openStop(s); });
      const m = new maplibregl.Marker({ element: wrap }).setLngLat([s.lon, s.lat]).addTo(map);
      polMarkers.push({ marker: m, el: wrap, stopIndex: i });
    });
  });
  trip.legs.forEach((l, i) => {
    const el = document.createElement('div');
    el.className = 'badge'; el.textContent = MODES[l.mode].emoji; el.style.setProperty('--ring', MODES[l.mode].color);
    el.addEventListener('click', e => { e.stopPropagation(); openLeg(l); });
    const mid = l.path[Math.floor(l.path.length / 2)];
    const marker = new maplibregl.Marker({ element: el }).setLngLat(mid).addTo(map);
    badgeMarkers.push({ marker, el, index: i });
  });
  updateScale();
  declutter();
}
function setReached(stopsReached, legsDone) {
  stopMarkers.forEach(m => m.el.classList.toggle('pending', m.index >= stopsReached));
  polMarkers.forEach(m => m.el.classList.toggle('pending', m.stopIndex >= stopsReached));
  badgeMarkers.forEach(m => m.el.classList.toggle('pending', m.index >= legsDone));
}
function updateScale() {
  const z = map.getZoom();
  $('map').style.setProperty('--s', scaleAt(z));
  polMarkers.forEach(m => m.el.classList.toggle('far', z < 5));
}
// Hide the polaroids of a stop that sits too close, on screen, to an earlier stop's polaroids.
function declutter() {
  const s = scaleAt(map.getZoom()), minDx = 150 * s, minDy = 120 * s, kept = [], hide = new Set();
  trip.stops.forEach((st, i) => {
    if (!polMarkers.some(m => m.stopIndex === i)) return;
    const p = map.project([st.lon, st.lat]);
    if (kept.some(k => Math.abs(k.x - p.x) < minDx && Math.abs(k.y - p.y) < minDy)) hide.add(i);
    else kept.push(p);
  });
  polMarkers.forEach(m => m.el.classList.toggle('crowded', hide.has(m.stopIndex)));
}

// ---------- camera ----------
const PAD = { top: 150, bottom: 110, left: 40, right: 40 };
function fitPoints(points, duration, maxZoom = 12) {
  if (!points.length) return;
  if (points.length === 1) { map.easeTo({ center: points[0], zoom: 8, duration }); return; }
  const b = new maplibregl.LngLatBounds(points[0], points[0]);
  points.forEach(p => b.extend(p));
  map.fitBounds(b, { padding: PAD, duration, maxZoom });
}
const fitAll = duration => fitPoints(trip.stops.map(s => [s.lon, s.lat]), duration);

// ---------- bottom sheet and photo viewer ----------
function fillPhotos(list) {
  const box = $('sheet-photos'); box.textContent = '';
  list.forEach((p, i) => {
    const d = document.createElement('div'); d.className = 'ph';
    if (p.url) { const im = document.createElement('img'); im.src = p.url; im.loading = 'lazy'; im.alt = p.caption; d.append(im); }
    else { d.style.background = '#' + ((Number(p.tint) || 0xF9D5B8) & 0xFFFFFF).toString(16).padStart(6, '0'); d.textContent = p.emoji; }
    d.addEventListener('click', () => openLightbox(list, i));
    box.append(d);
  });
}
function openSheet(title, sub, note, photos) {
  $('sheet-title').textContent = title; $('sheet-sub').textContent = sub;
  $('sheet-note').textContent = note || ''; $('sheet-note').hidden = !note;
  fillPhotos(photos); $('sheet').hidden = false; $('sheet').scrollTop = 0;
}
const closeSheet = () => { $('sheet').hidden = true; };
function fmtDate(iso) {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? iso : d.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });
}
function openStop(s) {
  const i = trip.stops.indexOf(s), prev = trip.stops[i - 1];
  const how = i > 0 ? ` · ${L.by} ${MODES[s.mode].emoji} ${L.modes[s.mode]}${prev ? ` ${L.from} ${prev.name}` : ''}` : '';
  openSheet(s.name, fmtDate(s.date) + how, s.note || (i === 0 ? L.start : ''), photosOfStop(s.id));
  map.easeTo({ center: [s.lon, s.lat], duration: 500 });
}
function openLeg(l) {
  const km = Math.max(1, Math.round(haversineKm(l.from, l.to))).toLocaleString(lang);
  openSheet(`${l.from.name} → ${l.to.name}`, `${MODES[l.mode].emoji} ${L.modes[l.mode]} · ${km} km`, l.to.routeNote, photosOfLeg(l.id));
}
let lb = { list: [], i: 0 };
function showLb() {
  const p = lb.list[lb.i];
  if (p.url) { $('lb-img').src = p.url; $('lb-img').hidden = false; } else { $('lb-img').hidden = true; }
  $('lb-caption').textContent = p.caption || (p.url ? '' : p.emoji);
  $('lb-count').textContent = `${lb.i + 1} / ${lb.list.length}`;
  const many = lb.list.length > 1;
  $('lb-prev').hidden = $('lb-next').hidden = !many;
}
function openLightbox(list, i) { lb = { list, i }; showLb(); $('lightbox').hidden = false; }
function stepLb(d) { lb.i = (lb.i + d + lb.list.length) % lb.list.length; showLb(); }
$('lb-close').onclick = () => { $('lightbox').hidden = true; };
$('lb-prev').onclick = () => stepLb(-1);
$('lb-next').onclick = () => stepLb(1);
$('sheet-close').onclick = closeSheet;
document.addEventListener('keydown', e => {
  if (!$('lightbox').hidden) {
    if (e.key === 'Escape') $('lightbox').hidden = true;
    if (e.key === 'ArrowLeft') stepLb(-1);
    if (e.key === 'ArrowRight') stepLb(1);
  } else if (e.key === 'Escape') closeSheet();
});
let touchX = null;
$('lightbox').addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
$('lightbox').addEventListener('touchend', e => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX; touchX = null;
  if (Math.abs(dx) > 50 && lb.list.length > 1) stepLb(dx < 0 ? 1 : -1);
}, { passive: true });

// ---------- playback ----------
function setVehicle(mode, lngLat) {
  if (!vehicle) {
    const el = document.createElement('div'); el.className = 'vehicle';
    vehicle = new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(map);
  }
  const el = vehicle.getElement();
  el.textContent = MODES[mode].emoji; el.style.setProperty('--ring', MODES[mode].color);
  vehicle.setLngLat(lngLat);
}
async function play() {
  if (playing) { cancelPlay = true; return; }
  if (trip.stops.length < 2) return;
  playing = true; cancelPlay = false; closeSheet(); renderHeader();
  const src = map.getSource('legs');
  src.setData(legFeatures([]));
  setReached(1, 0);
  const first = trip.stops[0];
  map.easeTo({ center: [first.lon, first.lat], zoom: 7, duration: 800 });
  await sleep(1000);
  for (let i = 0; i < trip.legs.length && !cancelPlay; i++) {
    const l = trip.legs[i];
    fitPoints([[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]], 900, 9.5);
    await sleep(1000);
    const dur = Math.min(1400 + Math.sqrt(haversineKm(l.from, l.to)) * 90, 4500);
    const start = performance.now();
    await new Promise(resolve => {
      const frame = now => {
        const f = Math.min((now - start) / dur, 1);
        const part = truncate(l.path, ease(f));
        src.setData(legFeatures(trip.legs.slice(0, i), { mode: l.mode, path: part }));
        setVehicle(l.mode, part[part.length - 1]);
        if (f >= 1 || cancelPlay) resolve(); else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    if (cancelPlay) break;
    setReached(i + 2, i + 1);
    declutter();
    await sleep(700);
  }
  if (vehicle) { vehicle.remove(); vehicle = null; }
  src.setData(legFeatures(trip.legs));
  setReached(trip.stops.length, trip.legs.length);
  declutter();
  playing = false; cancelPlay = false; renderHeader();
  fitAll(1000);
}
$('play').onclick = play;

// ---------- show a trip ----------
function show(row, first) {
  trip = buildTrip(row); updatedAt = row.updated_at;
  renderHeader();
  map.getSource('legs').setData(legFeatures(trip.legs));
  buildMarkers();
  setReached(trip.stops.length, trip.legs.length);
  if (first) {
    if (trip.stops.length) fitAll(0); else showStatus(L.empty);
  }
}
async function refresh(first) {
  try {
    const row = await fetchTrip();
    if (!row) { showStatus(L.notFound); return false; }
    hideStatus();
    if (first || row.updated_at !== updatedAt) { if (!playing) show(row, first); }
    else renderHeader();
    return true;
  } catch (e) {
    if (first) showStatus(L.offline); else showStatus(L.offline, true);
    return false;
  }
}

// Phones that have the Wayfolio app can open the trip there instead.
if (token && /android/i.test(navigator.userAgent)) {
  const a = $('open-app');
  a.textContent = L.openApp;
  a.href = `intent://follow?t=${encodeURIComponent(token)}#Intent;scheme=wayfolio;package=com.wayfolio.app;end`;
  a.hidden = false;
}

if (!token) {
  showStatus(L.noLink);
} else {
  showStatus(L.loading);
  map = new maplibregl.Map({
    container: 'map', style: STYLE_URL, center: [2.5, 46.6], zoom: 4, attributionControl: { compact: true },
  });
  map.on('zoom', updateScale);
  map.on('moveend', declutter);
  map.on('click', closeSheet);
  map.on('load', async () => {
    addRouteLayers();
    await refresh(true);
    setInterval(() => refresh(false), REFRESH_MS);
  });
  // Keep the "updated x ago" text fresh.
  setInterval(() => { if (trip && !playing) renderHeader(); }, 30000);
}
