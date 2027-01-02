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
    stops: n => (n === 1 ? '1 stop' : `${n} stops`), photos: n => (n === 1 ? '1 photo' : `${n} photos`),
    play: 'Play', albumShort: 'Album', stop: 'Stop', skip: 'Skip', go: 'Continue',
    hide: 'Back to the map', toMap: 'Map', reopen: 'Show this stop again', close: 'Close', prev: 'Previous', next: 'Next',
    look: 'Map', style: 'Map style', styles: ['Friendly', 'Old map'], show: 'Show', items: { photos: 'Photos', vehicles: 'Vehicles', names: 'Names' }, album: 'Photo album of the trip', start: 'Where it all began', route: m => `Route: ${m}`,
    loading: 'Loading the trip…', noLink: 'This page needs a trip link. Ask the traveler to send it again.',
    notFound: 'This link does not work. It may have changed, so ask the traveler for a new one.',
    offline: 'Could not load the trip. Check your connection.', empty: 'No stops yet. Check back soon!',
    updated: t => `Updated ${t}`, ago: { now: 'just now', min: n => `${n} min ago`, h: n => `${n} h ago`, d: n => `${n} d ago` },
    modes: { WALK: 'Walk', BIKE: 'Bike', MOTORBIKE: 'Motorbike', CAR: 'Car', BUS: 'Bus', TRAIN: 'Train', PLANE: 'Plane', BOAT: 'Boat', OTHER: 'Other' },
    openApp: 'Open in the app',
    like: 'Like', unlike: 'Take the heart back', you: 'You', and: (a, b) => `${a} and ${b}`, cancel: 'Cancel', save: 'Save', send: 'Send',
    nameTitle: 'What’s your first name?', nameWhy: 'So the traveler knows who the heart is from. You’re only asked once.', nameHint: 'First name', nameChange: 'Change my name',
  },
  fr: {
    stops: n => (n <= 1 ? `${n} étape` : `${n} étapes`), photos: n => (n <= 1 ? `${n} photo` : `${n} photos`),
    play: 'Voir', albumShort: 'Album', stop: 'Arrêter', skip: 'Passer', go: 'Continuer',
    hide: 'Retour à la carte', toMap: 'Carte', reopen: 'Revoir cette étape', close: 'Fermer', prev: 'Précédente', next: 'Suivante',
    look: 'Carte', style: 'Style de carte', styles: ['Colorée', 'Carte ancienne'], show: 'Afficher', items: { photos: 'Photos', vehicles: 'Véhicules', names: 'Noms' }, album: 'Album photo du voyage', start: 'Là où tout a commencé', route: m => `Trajet : ${m}`,
    loading: 'Chargement du voyage…', noLink: 'Cette page a besoin d’un lien de voyage. Demande-le à la personne qui voyage.',
    notFound: 'Ce lien ne fonctionne pas. Il a peut-être changé, demande-en un nouveau.',
    offline: 'Impossible de charger le voyage. Vérifie ta connexion.', empty: 'Pas encore d’étape. Reviens bientôt !',
    updated: t => `Mis à jour ${t}`, ago: { now: 'à l’instant', min: n => `il y a ${n} min`, h: n => `il y a ${n} h`, d: n => `il y a ${n} j` },
    modes: { WALK: 'Marche', BIKE: 'Vélo', MOTORBIKE: 'Moto', CAR: 'Voiture', BUS: 'Bus', TRAIN: 'Train', PLANE: 'Avion', BOAT: 'Bateau', OTHER: 'Autre' },
    openApp: 'Ouvrir dans l’appli',
    like: 'J’aime', unlike: 'Retirer le cœur', you: 'Toi', and: (a, b) => `${a} et ${b}`, cancel: 'Annuler', save: 'Enregistrer', send: 'Envoyer',
    nameTitle: 'Quel est ton prénom ?', nameWhy: 'Pour que la personne qui voyage sache de qui vient le cœur. On ne te le demande qu’une fois.', nameHint: 'Prénom', nameChange: 'Changer mon prénom',
  },
};
const lang = (navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';
const L = T[lang];
document.documentElement.lang = lang;

// ---------- small helpers ----------
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const ease = t => t * t * (3 - 2 * t);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
/** Things remembered on this phone. Private browsing may refuse; then they are simply forgotten. */
const memory = {
  get(k) { try { return localStorage.getItem('wayfolio-' + k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('wayfolio-' + k, v); } catch (e) { /* fine */ } },
};
/** Straight-line interpolation through [x, y] pairs, like the zoom curves in the app. */
function curveAt(x, stops) {
  if (x <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [x0, y0] = stops[i - 1], [x1, y1] = stops[i];
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return stops[stops.length - 1][1];
}
const icon = (name, solid) => `<svg viewBox="0 0 24 24" aria-hidden="true"${solid ? ' class="solid"' : ''}><path d="${ICONS[name]}"/></svg>`;
function button({ name, solid, text, label, cls = '', after }, onClick) {
  const b = el('button', `btn ${text ? 'wide ' : ''}${cls}`);
  b.type = 'button';
  if (name) b.innerHTML = icon(name, solid); // only our own drawings
  if (text) { const s = el('span', '', text); if (after) b.prepend(s); else b.append(s); }
  if (label) { b.setAttribute('aria-label', label); b.title = label; }
  b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
  return b;
}
/** The app's still drawing of a vehicle, with a light outline so it reads on any background. */
function vehicleSvg(mode) {
  const halo = look === 'sepia' ? '#F3E5BF' : '#FFFFFF';
  const join = 'stroke-linejoin="round" stroke-linecap="round"';
  const parts = SPRITES[mode];
  return '<svg viewBox="-3 -3 126 90" overflow="visible" aria-hidden="true">'
    + parts.map(([d, , , w]) => `<path d="${d}" fill="none" stroke="${halo}" stroke-width="${w + 5}" ${join}/>`).join('')
    + parts.map(([d, f, s, w]) => `<path d="${d}" fill="${f || 'none'}" stroke="${s || 'none'}" stroke-width="${w}" ${join}/>`).join('')
    + '</svg>';
}

// ---------- route lines (RouteStyles.kt): layers bottom first; [colour, width, dash, butt ends, opacity] ----------
const RED = '#B3261E', PAPER = '#ECD9A9', WHITE = '#FFFFFF';
const LINES = {
  friendly: {
    WALK: [['#5E9C55', 5, [.1, 2.2]]],
    BIKE: [['#3E9A5F', 4.5, [2, 1.5]]],
    CAR: [['#A9440F', 9], ['#F2863D', 6], [WHITE, 1.8, [1.6, 1.8], true]],
    BUS: [['#24508F', 9], ['#4A90D9', 6], [WHITE, 2, [.7, 2]]],
    TRAIN: [['#4B3577', 9, [.28, .9], true], ['#7B5EA7', 3.4, null, true]],
    PLANE: [[WHITE, 7, null, false, .6], ['#E0527A', 2.6, [2.4, 2.4]]],
    BOAT: [['#1FA3A3', 4.2, [2.4, 1.3, .1, 1.3]]],
    OTHER: [['#8C8C8C', 3.5, [2, 2]]],
  },
  sepia: {
    WALK: [[RED, 4, [.1, 2.4]]],
    BIKE: [[RED, 3.5, [1.2, 1.6]]],
    CAR: [[RED, 8], [PAPER, 4]],
    BUS: [[RED, 8], [PAPER, 4], [RED, 1.6, [1.6, 1.6], true]],
    TRAIN: [[RED, 9, [.28, .9], true], [RED, 3.2, null, true]],
    PLANE: [[RED, 2.6, [3.2, 3.2]]],
    BOAT: [[RED, 3.6, [3, 2]]],
    OTHER: [[RED, 3, [2, 1.4, .1, 1.4]]],
  },
};
for (const look of Object.values(LINES)) look.MOTORBIKE = look.CAR; // the same road
const MODES = Object.keys(LINES.friendly);
const BEND = { WALK: .05, BIKE: .08, MOTORBIKE: .06, CAR: .06, BUS: .07, TRAIN: .04, PLANE: .22, BOAT: .10, OTHER: 0 };

// ---------- geometry ----------
function haversineKm(a, b) {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
function routePath(a, b, mode, steps = 48) {
  // Planes always arc upward on the screen, whichever way they fly.
  const bend = mode === 'PLANE' && b.lon < a.lon ? -BEND.PLANE : BEND[mode];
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

// ---------- state ----------
const token = decodeURIComponent(location.hash.replace(/^#/, '')).trim();
/** What is left off the map. */
const hidden = new Set((memory.get('hidden') || '').split(' ').filter(Boolean));
let look = memory.get('look') === 'sepia' ? 'sepia' : 'friendly';
let map, trip = null, updatedAt = null, newer = null;
/** What the map shows during playback: how many stops and legs are reached. */
let reached = null;
let legMarkers = [], photoMarkers = [], signMarkers = [], vehicle = null;
/** The running playback, or null: { run, leg: AbortControllers, story: { target, done } | null, bare } */
let playback = null;
/** The open page (a stop or a route), outside playback. */
let page = null;

function showStatus(text, toast = false) {
  const s = $('status');
  s.textContent = text; s.className = 'panel' + (toast ? ' toast' : ''); s.hidden = false;
  if (toast) setTimeout(() => { if (s.textContent === text) s.hidden = true; }, 4000);
}
const hideStatus = () => { $('status').hidden = true; };

// ---------- data ----------
async function rpc(name, body) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_follow: token, ...body }),
  });
  if (!r.ok) throw Object.assign(new Error('http ' + r.status), { status: r.status });
  return r.status === 204 ? null : r.json();
}
const fetchTrip = () => rpc('follow_trip'); // null when the link is wrong

// ---------- hearts (Likes.kt in the app) ----------
// A follower's only trace on the server: a first name and an id made up here, which nobody else gets to see.
const HEART = 'M12 20.3C5.6 15.6 3 12.5 3 8.9C3 6.1 5.1 4 7.7 4c1.7 0 3.3.9 4.3 2.4C13 4.9 14.6 4 16.3 4C18.9 4 21 6.1 21 8.9c0 3.6-2.6 6.7-9 11.4z';
const heart = on => `<svg class="heart${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART}"/></svg>`;
let me = memory.get('me'), myName = memory.get('name') || '';
if (!me) {
  const b = crypto.getRandomValues(new Uint8Array(16)), h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  me = [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
  memory.set('me', me);
}
/** Everyone's hearts as the server last gave them; null until it has, or when it does not know hearts. */
let hearts = null, sendingHearts = null;
/** Hearts given or taken back that the server has not heard of yet: target id -> true or false. */
let unsent = {};
const keepUnsent = () => memory.set('unsent-' + trip.id, JSON.stringify(unsent));
const heartsOn = () => !!hearts && hearts.on;
const liked = id => (id in unsent ? unsent[id] : !!hearts && hearts.likes.some(l => l.t === id && l.me));
/** "You", then the others; someone whose browser forgot them and liked it again counts once. */
function likers(id) {
  const names = liked(id) ? [L.you] : [], known = new Set(liked(id) ? [myName.toLowerCase()] : []);
  for (const l of heartsOn() ? hearts.likes : []) {
    if (l.t !== id || l.me || known.has(l.n.toLowerCase())) continue;
    known.add(l.n.toLowerCase()); names.push(l.n);
  }
  return names;
}
const inWords = n => (n.length < 2 ? n.join('') : L.and(n.slice(0, -1).join(', '), n[n.length - 1]));

/** Sends what waits, then reads everyone's hearts. Quiet when it fails: it is tried again every minute. */
async function syncHearts() {
  if (!trip) return;
  if (sendingHearts) { await sendingHearts; return syncHearts(); }
  sendingHearts = (async () => {
    try {
      if (hearts === null) unsent = JSON.parse(memory.get('unsent-' + trip.id) || '{}');
      for (const [id, on] of Object.entries(unsent)) {
        // 400: refused for good, because the photo is gone or hearts were switched off.
        await rpc('set_like', { p_target: id, p_who: me, p_name: myName, p_on: on }).catch(e => { if (e.status !== 400) throw e; });
        if (hearts) { hearts.likes = hearts.likes.filter(l => l.t !== id || !l.me); if (on) hearts.likes.push({ t: id, n: myName, me: true }); }
        if (unsent[id] === on) { delete unsent[id]; keepUnsent(); }
      }
      hearts = await rpc('trip_likes', { p_who: me });
    } catch (e) { /* offline, or the server does not know hearts yet */ }
  })();
  await sendingHearts;
  sendingHearts = null;
  showHearts();
}
function toggleHeart(id) {
  if (!myName) { askName(true, () => toggleHeart(id)); return; }
  unsent[id] = !liked(id);
  keepUnsent(); showHearts(id); syncHearts();
}
/** Puts the hearts on whatever is open: the stop's card, the prints and the full-screen photo. */
function showHearts(given) {
  const at = page || (playback && playback.story && playback.story.place), card = $('st-heart'), names = $('st-likes');
  const stop = heartsOn() && at && !at.isLeg && !$('story').hidden ? at.id : null;
  card.hidden = !stop;
  const who = stop ? likers(stop) : [];
  names.hidden = !who.length;
  const before = names.offsetHeight;
  if (stop) {
    card.innerHTML = heart(liked(stop)); card.setAttribute('aria-label', liked(stop) ? L.unlike : L.like);
    card.classList.toggle('jump', given === stop && liked(stop));
    names.innerHTML = heart(true); names.append(el('span', '', inWords(who)));
    names.onclick = liked(stop) ? e => { e.stopPropagation(); askName(false); } : null;
    names.title = liked(stop) ? L.nameChange : '';
  }
  if (names.offsetHeight !== before || stop) fitStory();
  document.querySelectorAll('[data-photo]').forEach(p => p.classList.toggle('liked', heartsOn() && likers(p.dataset.photo).length > 0));
  document.querySelectorAll('[data-stop]').forEach(d => {
    const by = heartsOn() ? likers(d.dataset.stop) : [];
    d.hidden = !by.length; d.innerHTML = heart(true); d.append(el('span', '', inWords(by)));
  });
  const photo = viewed.photos[viewed.i], pill = $('v-heart');
  pill.hidden = !(heartsOn() && photo && photo.id);
  if (!pill.hidden) {
    pill.innerHTML = heart(liked(photo.id)); pill.setAttribute('aria-label', liked(photo.id) ? L.unlike : L.like);
    pill.classList.toggle('jump', given === photo.id && liked(photo.id));
    const by = likers(photo.id);
    if (by.length) pill.append(el('span', '', inWords(by)));
  }
  $('viewer').classList.toggle('hearts', !pill.hidden);
}
/** Asks for the first name that goes with the hearts: with the very first one, or to change it. */
function askName(first, then) {
  const veil = el('div', 'veil'), box = el('form', 'panel window'), field = el('input'), row = el('div', 'row');
  field.maxLength = 24; field.value = myName; field.placeholder = L.nameHint; field.autocomplete = 'given-name'; field.autocapitalize = 'words'; field.setAttribute('aria-label', L.nameHint);
  const no = el('button', 'btn', L.cancel), yes = el('button', 'btn clay');
  no.type = 'button'; yes.type = 'submit'; yes.innerHTML = first ? heart(true) : ''; yes.append(el('span', '', first ? L.send : L.save));
  const check = () => { yes.disabled = !field.value.trim(); };
  field.addEventListener('input', check); check();
  no.addEventListener('click', back);
  veil.addEventListener('click', e => { if (e.target === veil) back(); });
  let given = false;
  box.addEventListener('submit', e => {
    e.preventDefault();
    const typed = field.value.replace(/\s+/g, ' ').trim(), name = typed.charAt(0).toUpperCase() + typed.slice(1);
    if (!name || given) return;
    given = true; field.blur(); back();
    if (name === myName) return;
    myName = name; memory.set('name', name);
    // Any heart sent again carries the new name to all the others.
    const mine = !first && hearts && hearts.likes.find(l => l.me && !(l.t in unsent));
    if (mine) { unsent[mine.t] = true; keepUnsent(); syncHearts(); }
    if (then) then();
  });
  row.append(no, yes);
  box.append(el('h2', '', L.nameTitle), ...(first ? [el('p', '', L.nameWhy)] : []), field, row);
  veil.append(box); document.body.append(veil);
  openLayer('name', () => veil.remove());
  field.focus();
}

// ---------- names with two levels ----------
// "Sydney – Addison Road", "Australia – Sydney". Same rules as StopNames.kt in the app.
const DASH = ' – ';
const COUNTRIES = (() => {
  const all = new Set(), cityStates = ['SG', 'MC', 'LU', 'SM', 'VA', 'HK', 'MO', 'GI', 'DJ'];
  const AZ = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  for (const lang of ['en', 'fr']) {
    try {
      const names = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' });
      for (const a of AZ) for (const b of AZ) {
        const n = !cityStates.includes(a + b) && names.of(a + b);
        if (n) all.add(n.toLowerCase());
      }
    } catch { /* a browser without country names: the country is then shown like a city */ }
  }
  return all;
})();
function levels(name) {
  const i = name.indexOf(DASH), larger = i < 0 ? '' : name.slice(0, i).trim(), smaller = i < 0 ? '' : name.slice(i + DASH.length).trim();
  if (!larger || !smaller) return { city: name };
  return COUNTRIES.has(larger.toLowerCase()) ? { city: smaller } : { city: larger, detail: smaller };
}
const sameCity = (a, b) => a.city.toLowerCase() === b.city.toLowerCase();
/** What tells the two ends apart: the cities, or the details inside one city. */
function routeName(from, to) {
  const a = levels(from), b = levels(to);
  return sameCity(a, b) ? `${a.detail ? a.city + DASH + a.detail : a.city} → ${b.detail || b.city}` : `${a.city} → ${b.city}`;
}
/** On the map: the city, or the detail when the trip has several stops in that city. */
function shortName(stop) {
  const l = levels(stop.name);
  return trip.stops.some(s => s !== stop && sameCity(levels(s.name), l)) ? l.detail || l.city : l.city;
}

/** Where a photo was pinned; it is stored as [lat, lon]. */
const spotOf = a => (Array.isArray(a) && Math.abs(a[0]) <= 90 && Math.abs(a[1]) <= 180 ? [a[1], a[0]] : null);

function buildTrip(row) {
  const d = row.data || {};
  const stops = (d.stops || []).map(s => ({
    id: s.id, name: s.name, lat: s.lat, lon: s.lon, date: s.date, at: [s.lon, s.lat],
    mode: MODES.includes(s.mode) ? s.mode : 'OTHER', note: (s.note || '').trim(), routeNote: (s.routeNote || '').trim(),
  }));
  const photos = (d.photos || []).map(p => ({
    id: p.id, owner: p.stopId || p.legId, at: spotOf(p.at), caption: p.caption || '',
    url: p.path ? `${SUPABASE_URL}/storage/v1/object/public/photos/${p.path}` : null,
    emoji: p.emoji || '🖼️', tint: '#' + ((Number(p.tint) || 0xF9D5B8) & 0xFFFFFF).toString(16).padStart(6, '0'),
  }));
  const of = id => photos.filter(p => p.owner === id);
  stops.forEach(s => { s.photos = of(s.id); });
  const legs = stops.slice(1).map((to, i) => {
    const from = stops[i], path = routePath(from, to, to.mode);
    let km = 0;
    for (let k = 1; k < path.length; k++) km += haversineKm(path[k - 1], path[k]);
    return {
      id: 'leg-' + to.id, isLeg: true, from, to, mode: to.mode, path, km, name: routeName(from.name, to.name),
      mid: path[path.length >> 1], note: to.routeNote, photos: of('leg-' + to.id),
    };
  });
  // Every photo in travel order: the way to a stop first, then the stop itself.
  const album = stops.flatMap((s, i) => [legs[i - 1], s]).filter(p => p && p.photos.length);
  return { id: row.id, title: row.title, stops, legs, album, km: legs.reduce((n, l) => n + l.km, 0) };
}
const placeById = id => trip.stops.find(s => s.id === id) || trip.legs.find(l => l.id === id);

/** A photo, or the coloured emoji of the sample trip. */
function picture(p, lazy) {
  const box = el('div', 'img');
  if (p.url) {
    const im = el('img');
    if (lazy) im.loading = 'lazy';
    im.decoding = 'async'; im.alt = p.caption; im.src = p.url;
    box.append(im);
  } else { box.style.background = p.tint; box.textContent = p.emoji; }
  return box;
}

// ---------- header, tools and the buttons at the bottom ----------
function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return L.ago.now;
  if (s < 3600) return L.ago.min(Math.round(s / 60));
  if (s < 86400) return L.ago.h(Math.round(s / 3600));
  return L.ago.d(Math.round(s / 86400));
}
const kmText = km => Math.round(km).toLocaleString(lang) + ' km';

function renderHeader() {
  $('title').textContent = trip.title;
  $('meta').textContent = `${L.stops(trip.stops.length)} · ${kmText(trip.km)}`;
  $('updated').textContent = L.updated(timeAgo(updatedAt));
  document.title = trip.title + ' · Wayfolio';
  $('header').hidden = false;
}
let menuOpen = false;
/** The little menu of the map button: what is on the map, and in which colours. */
function mapMenu() {
  const menu = el('div', 'panel'), row = () => el('div', 'tiles');
  menu.id = 'menu';
  const tile = (cls, name, on, act) => {
    const b = el('button', `tile ${cls}${on ? ' on' : ''}`);
    b.type = 'button'; b.setAttribute('aria-pressed', on);
    const pic = el('span', 'pic');
    b.append(pic, el('span', '', name));
    b.addEventListener('click', e => { e.stopPropagation(); act(); });
    return [b, pic];
  };
  const items = row(), styles = row();
  for (const [key, name] of Object.entries(L.items)) {
    const [b, pic] = tile('item', name, !hidden.has(key), () => {
      if (!hidden.delete(key)) hidden.add(key);
      memory.set('hidden', [...hidden].join(' '));
      showItems(); renderButtons();
    });
    pic.innerHTML = key === 'vehicles' ? vehicleSvg('TRAIN') : icon(key === 'photos' ? 'PHOTO' : 'LETTER');
    items.append(b);
  }
  ['friendly', 'sepia'].forEach((k, i) => styles.append(tile(k, L.styles[i], look === k, () => { if (look !== k) switchLook(); })[0]));
  menu.append(el('h3', '', L.show), items, el('h3', '', L.style), styles);
  return menu;
}
document.addEventListener('click', e => {
  if (!menuOpen || e.target.closest('#tools')) return;
  menuOpen = false; renderButtons();
  if (e.target.closest('#map')) e.stopPropagation(); // that tap only closes the menu
}, true);
/** Puts on the map what is switched on; the vehicle that travels during the playback always shows. */
function showItems() {
  $('map').classList.toggle('no-photos', hidden.has('photos'));
  $('map').classList.toggle('no-vehicles', hidden.has('vehicles'));
  if (map.getLayer('stops-name')) map.setLayoutProperty('stops-name', 'visibility', hidden.has('names') ? 'none' : 'visible');
}
/** Draws all buttons for what is going on right now. */
function renderButtons() {
  if (!trip) return;
  const tools = $('tools');
  tools.replaceChildren(button({ name: 'LAYERS', label: L.look }, () => { menuOpen = !menuOpen; renderButtons(); }));
  if (menuOpen) tools.append(mapMenu());
  // Phones that have the Wayfolio app can open the trip there instead.
  if (/android/i.test(navigator.userAgent)) {
    const a = el('a', 'btn', L.openApp);
    a.href = `intent://follow?t=${encodeURIComponent(token)}#Intent;scheme=wayfolio;package=com.wayfolio.app;end`;
    tools.append(a);
  }
  tools.hidden = false;

  const left = el('div'), right = el('div');
  if (playback) {
    const { story } = playback;
    if (story) {
      left.append(
        button({ name: 'STOP', solid: true, label: L.stop }, stopPlayback),
        button({ name: playback.bare ? 'EYE' : 'EYE_OFF', label: playback.bare ? L.reopen : L.hide }, toggleStory),
      );
      right.append(button({ name: 'PLAY', solid: true, text: L.go, cls: 'clay' }, () => story.done()));
    } else {
      left.append(button({ name: 'STOP', solid: true, text: L.stop }, stopPlayback));
      if (playback.leg) right.append(button({ name: 'SKIP', solid: true, text: L.skip, after: true }, skipPart));
    }
  } else if (page) {
    // From any stop but the last one the trip can be played on from there.
    const here = trip.stops.indexOf(page), on = here >= 0 && here < trip.stops.length - 1;
    left.append(button({ name: 'MAP', text: on ? L.toMap : L.hide, label: L.hide }, back));
    if (on) right.append(button({ name: 'PLAY', solid: true, text: L.go, cls: 'clay' }, () => { playNext = here; back(); }));
  } else if (trip.stops.length >= 2) {
    left.append(button({ name: 'PLAY', solid: true, text: L.play }, () => play(0)));
  }
  if (!playback && !page && trip.album.length) left.append(button({ name: 'ALBUM', text: L.albumShort, label: L.album }, openAlbum));
  $('bar').replaceChildren(left, right);
  $('top').classList.toggle('away', !$('story').hidden);
}

// ---------- layers on top of the map: the phone's back button closes the topmost ----------
const layers = [];
function openLayer(name, close) {
  layers.push({ name, close });
  history.pushState({ layers: layers.length }, '');
}
let goingBack = false;
/** The stop to play on from once its page is closed. */
let playNext = null;
/** Closes the topmost layer. A double tap must not go back twice and leave the page. */
function back() {
  if (goingBack || !layers.length) return;
  goingBack = true;
  history.back();
}
addEventListener('popstate', () => {
  goingBack = false;
  const l = layers.pop();
  if (!l) return;
  l.close();
  const from = playNext;
  playNext = null;
  if (from !== null && !layers.length) play(from); else idle();
});

/** Nothing covers the map any more: show what came in meanwhile and play what is new. */
function idle() {
  if (playback || layers.length || !trip) return;
  if (newer) { const row = newer; newer = null; show(row, false); return; }
  const key = 'seen-' + trip.id, seen = Number(memory.get(key) || 0), now = trip.stops.length;
  if (document.hidden) return;
  if (now) memory.set(key, now);
  if (seen >= 1 && seen < now) play(seen - 1);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && trip) { refresh(false); idle(); } });

// ---------- the map's look ----------
/** The same recolouring as SepiaStyle in the app: an old parchment map. */
function sepiaStyle(style) {
  const has = (id, ...parts) => parts.some(p => id.toLowerCase().includes(p));
  const LAND = '#ECD9A9', GREEN = '#E3D29E', BUILDING = '#DCC794', WATER = '#D2B982';
  for (const l of style.layers) {
    const p = l.paint = { ...l.paint }, id = l.id;
    if (l.type === 'background') l.paint = { 'background-color': LAND };
    else if (l.type === 'fill') {
      delete p['fill-pattern']; delete p['fill-outline-color'];
      p['fill-color'] = has(id, 'water') ? WATER : has(id, 'building') ? BUILDING
        : has(id, 'park', 'wood', 'forest', 'grass', 'landcover', 'landuse', 'scrub', 'farm') ? GREEN : LAND;
    } else if (l.type === 'fill-extrusion') p['fill-extrusion-color'] = BUILDING;
    else if (l.type === 'line') p['line-color'] = has(id, 'water') ? WATER : has(id, 'boundary', 'admin') ? '#8A6A3C' : '#BFA168';
    else if (l.type === 'symbol') Object.assign(p, { 'text-color': '#3F2A10', 'text-halo-color': LAND, 'icon-opacity': 0 });
    else if (l.type === 'hillshade' || l.type === 'raster') l.layout = { ...l.layout, visibility: 'none' };
  }
  return style;
}
let baseStyle = null;
async function mapStyle() {
  if (!baseStyle) {
    const r = await fetch(STYLE_URL);
    if (!r.ok) throw new Error('style ' + r.status);
    baseStyle = await r.json();
  }
  const style = JSON.parse(JSON.stringify(baseStyle));
  return look === 'sepia' ? sepiaStyle(style) : style;
}
function dressPage() {
  document.documentElement.classList.toggle('sepia', look === 'sepia');
  document.querySelector('meta[name=theme-color]').content = look === 'sepia' ? '#F6E8C4' : '#EDF1F6';
  if (look !== 'sepia' || document.documentElement.style.getPropertyValue('--grain')) return;
  const c = el('canvas'); c.width = c.height = 192;
  const g = c.getContext('2d'), px = g.createImageData(192, 192), n = k => Math.floor(Math.random() * k);
  for (let i = 0; i < px.data.length; i += 4) {
    const v = n(100);
    if (v < 38) px.data.set([70, 45, 20, 20 + n(26)], i);
    else if (v < 52) px.data.set([255, 248, 225, 14 + n(20)], i);
  }
  g.putImageData(px, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
}
let switching = false;
async function switchLook() {
  if (switching) return;
  switching = true;
  if (playback) stopPlayback();
  look = look === 'sepia' ? 'friendly' : 'sepia';
  memory.set('look', look);
  dressPage();
  renderButtons();
  try { await applyStyle(); } catch (e) { showStatus(L.offline, true); }
  switching = false;
}
/** Puts the map style in place, then our own lines and dots on top of it. */
async function applyStyle() {
  const style = await mapStyle();
  await new Promise(done => {
    map.once('style.load', done);
    map.setStyle(style, { diff: false });
  });
  addLayers();
  showItems();
  if (trip) { drawLines(); buildMarkers(); }
}

// ---------- lines and dots on the map ----------
const byZoom = (a, b, c) => ['interpolate', ['linear'], ['zoom'], 3, a, 6, b, 9, c];
const collection = features => ({ type: 'FeatureCollection', features });
const line = (mode, coordinates) => ({ type: 'Feature', properties: { mode }, geometry: { type: 'LineString', coordinates } });

function addLayers() {
  const sepia = look === 'sepia';
  // The line being drawn has its own small source, so a frame only re-sends that one line.
  for (const src of ['legs', 'live']) {
    map.addSource(src, { type: 'geojson', data: collection([]) });
    for (const mode of MODES) {
      LINES[look][mode].forEach(([color, width, dash, butt, opacity = 1], k) => {
        const paint = { 'line-color': color, 'line-width': width, 'line-opacity': opacity };
        if (dash) paint['line-dasharray'] = dash;
        map.addLayer({
          id: `${src}-${mode}-${k}`, type: 'line', source: src, filter: ['==', ['get', 'mode'], mode], paint,
          layout: { 'line-cap': butt ? 'butt' : 'round', 'line-join': 'round' },
        });
      });
    }
  }
  const paper = sepia ? '#F3E5BF' : WHITE;
  map.addSource('stops', { type: 'geojson', data: collection([]) });
  // The names have their own source: dots must not wait for the letters to be downloaded.
  map.addSource('names', { type: 'geojson', data: collection([]) });
  map.addLayer({ id: 'stops-halo', type: 'circle', source: 'stops', paint: { 'circle-radius': byZoom(5, 10, 14), 'circle-color': paper, 'circle-opacity': .9 } });
  map.addLayer({
    id: 'stops-dot', type: 'circle', source: 'stops',
    paint: { 'circle-radius': byZoom(3, 5.5, 8), 'circle-color': sepia ? '#8F1F19' : '#E07A4F', 'circle-stroke-color': paper, 'circle-stroke-width': byZoom(1.2, 2, 2.5) },
  });
  map.addLayer({
    id: 'stops-name', type: 'symbol', source: 'names',
    layout: {
      'text-field': ['get', 'name'], 'text-font': [sepia ? 'Noto Sans Italic' : 'Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10, 7, 13],
      'text-variable-anchor': ['top', 'right', 'left'], 'text-radial-offset': 1.1,
    },
    paint: { 'text-color': sepia ? '#3F2A10' : '#4A342A', 'text-halo-color': sepia ? PAPER : WHITE, 'text-halo-width': 2 },
  });
}
/** Lines and dots of everything reached so far ([reached] is null outside playback: all of it). */
function drawLines() {
  if (!map.getSource('legs')) return;
  const { stops, legs } = reached || { stops: trip.stops.length, legs: trip.legs.length };
  map.getSource('legs').setData(collection(trip.legs.slice(0, legs).map(l => ({ ...line(l.mode, l.path), properties: { mode: l.mode, id: l.id } }))));
  const dots = collection(trip.stops.slice(0, stops).map(s => ({ type: 'Feature', properties: { id: s.id, name: shortName(s) }, geometry: { type: 'Point', coordinates: s.at } })));
  map.getSource('stops').setData(dots);
  map.getSource('names').setData(dots);
}
function drawLive(leg, frac) {
  const src = map.getSource('live');
  if (!leg) {
    if (src) src.setData(collection([]));
    if (vehicle) { vehicle.remove(); vehicle = null; }
    return;
  }
  const part = truncate(leg.path, frac), tip = part[part.length - 1], before = part[part.length - 2] || tip;
  if (src) src.setData(collection(part.length > 1 ? [line(leg.mode, part)] : []));
  if (!vehicle) {
    const m = el('div', 'moving'), i = el('i');
    i.style.backgroundImage = `url(art/${leg.mode}.webp)`;
    m.append(i);
    vehicle = new maplibregl.Marker({ element: m }).setLngLat(tip).addTo(map);
    updateScale();
  }
  vehicle.getElement().classList.toggle('left', tip[0] < before[0]);
  vehicle.setLngLat(tip);
}

// ---------- photos and vehicles on the map ----------
const SLOTS = [[-36, -44, -5], [36, -44, 5], [0, -76, 0]];

/** A tap on something on the map. During the playback it is the same as the Skip button, wherever it lands. */
function tapped(e, act) {
  e.stopPropagation();
  if (playback) skipPart(); else act();
}
function buildMarkers() {
  [...legMarkers, ...photoMarkers, ...signMarkers].forEach(m => m.marker.remove());
  legMarkers = []; photoMarkers = []; signMarkers = [];
  const put = (element, at) => new maplibregl.Marker({ element }).setLngLat(at).addTo(map);
  trip.legs.forEach((l, i) => {
    const v = el('div', 'veh' + (l.path[25][0] < l.path[24][0] ? ' left' : ''));
    v.innerHTML = vehicleSvg(l.mode);
    v.addEventListener('click', e => tapped(e, () => openPage(l)));
    legMarkers.push({ marker: put(v, l.mid), el: v, leg: l, i });
  });
  const print = (p, cls, open) => {
    const wrap = el('div', 'pol-wrap'), pol = el('div', cls);
    pol.append(picture(p), el('div', 'cap hand', p.caption));
    pol.addEventListener('click', e => tapped(e, open));
    wrap.append(pol);
    return wrap;
  };
  // The number of photos of a place: for zoomed far out, or [near], where its photos are pinned elsewhere.
  const sign = (place, at, shown, near) => {
    const wrap = el('div', 'sign-wrap' + (near ? ' near' : '')), s = el('div', 'sign', String(place.photos.length));
    s.insertAdjacentHTML('afterbegin', icon('PHOTO'));
    s.addEventListener('click', e => tapped(e, () => openPage(place)));
    wrap.append(s);
    return { marker: put(wrap, at), el: wrap, place, at, shown };
  };
  const photosAt = (place, at, shown) => {
    const pinned = place.photos.filter(p => p.at);
    if (pinned.length) {
      // Pinned by the traveller: these stand at their own spots, instead of the pile.
      pinned.forEach(p => {
        const wrap = print(p, 'pol needle', () => openViewer(place.photos.map(q => ({ ...q, place: place.name })), place.photos.indexOf(p)));
        photoMarkers.push({ marker: put(wrap, p.at), el: wrap, place, at: p.at, shown, group: p, rank: 0 });
      });
      if (pinned.length < place.photos.length) photoMarkers.push({ ...sign(place, at, shown, true), group: place, rank: 2 });
    } else {
      place.photos.slice(0, 3).forEach((p, slot) => {
        const wrap = print(p, 'pol pin', () => openPage(place)), [ox, oy, tilt] = SLOTS[slot], pol = wrap.firstChild;
        pol.style.setProperty('--ox', ox); pol.style.setProperty('--oy', oy); pol.style.setProperty('--tilt', tilt + 'deg');
        photoMarkers.push({ marker: put(wrap, at), el: wrap, place, at, shown, group: place, rank: 1 });
      });
      // More than fit here: they are on its page.
      if (place.photos.length > 3) {
        const wrap = el('div', 'pol-wrap'); wrap.append(el('div', 'more', '+' + (place.photos.length - 3)));
        photoMarkers.push({ marker: put(wrap, at), el: wrap, place, at, shown, group: place, rank: 1 });
      }
    }
    // Zoomed far out a stop has a small sign with the number instead.
    if (place.photos.length && !place.isLeg) signMarkers.push(sign(place, at, shown, false));
  };
  trip.stops.forEach((s, i) => photosAt(s, s.at, r => r.stops > i));
  trip.legs.forEach((l, i) => photosAt(l, l.mid, r => r.legs > i));
  updateReached(); updateScale(); declutter();
}
/** The stop just arrived at, while its photos wait to be stamped on. */
let holding = null;
/** Hides whatever the playback has not reached. [stamp] names the place whose photos land just now. */
function updateReached(stamp) {
  if (stamp) holding = null;
  const all = { stops: Infinity, legs: Infinity }, r = reached || all;
  legMarkers.forEach(m => m.el.classList.toggle('pending', m.i >= r.legs));
  signMarkers.forEach(m => m.el.classList.toggle('pending', !m.shown(r)));
  photoMarkers.forEach(m => {
    m.el.classList.toggle('pending', m.place === holding || !(m.shown(r) || m.place === r.also));
    m.el.classList.toggle('stamp', m.place === stamp);
    if (m.place === stamp) m.el.firstChild.style.setProperty('--wait', Math.random() * .4 + 's');
  });
}
function updateScale() {
  const z = map.getZoom();
  $('map').style.setProperty('--s', curveAt(z, [[5, .55], [9, .85], [12, 1]]));
  photoMarkers.forEach(m => m.el.classList.toggle('far', z < 5));
  signMarkers.forEach(m => m.el.classList.toggle('far', z >= 5));
  // Zoomed far out, vehicles shrink, and short routes drop theirs.
  legMarkers.forEach(m => {
    const far = (km, k) => (m.leg.km > km ? k : 0);
    const k = curveAt(z, [[3, far(1500, .5)], [4.5, far(500, .65)], [5.5, far(80, .75)], [6.5, .85], [8, 1]]);
    m.el.style.setProperty('--k', k);
    m.el.classList.toggle('none', k < .15);
  });
  if (vehicle) vehicle.getElement().style.setProperty('--k', curveAt(z, [[3, .6], [6, .9], [8, 1]]));
}
/** Hides what would lie on top of something already showing: pinned photos go first, then piles, then signs. */
function declutter() {
  const s = curveAt(map.getZoom(), [[5, .55], [9, .85], [12, 1]]), kept = [], verdict = new Map();
  for (const m of [...photoMarkers].sort((a, b) => a.rank - b.rank)) {
    if (!verdict.has(m.group)) {
      const { x, y } = map.project(m.at);
      const box = m.rank === 0 ? [x - 28 * s, y - 98 * s, x + 28 * s, y - 22 * s] : m.rank === 1 ? [x - 75 * s, y - 120 * s, x + 75 * s, y] : [x - 22, y - 46, x + 22, y - 22];
      const clash = kept.some(k => k[0] < box[2] && box[0] < k[2] && k[1] < box[3] && box[1] < k[3]);
      if (!clash) kept.push(box);
      verdict.set(m.group, clash);
    }
    m.el.classList.toggle('crowded', verdict.get(m.group));
  }
  const signs = [];
  for (const m of signMarkers) {
    const p = map.project(m.at), clash = signs.some(k => Math.abs(k.x - p.x) < 48 && Math.abs(k.y - p.y) < 28);
    if (!clash) signs.push(p);
    m.el.classList.toggle('crowded', clash);
  }
}

// ---------- camera ----------
/** Room for the header, the buttons and the photos; never so much that nothing is left for the map. */
function padding(whole) {
  const w = innerWidth, h = innerHeight, side = Math.min(whole ? 76 : 84, w * .25);
  return { left: side, right: side, top: Math.min(whole ? 160 : 240, h * .36), bottom: Math.min(130, h * .22) };
}
function fit(points, duration, whole) {
  const lon = points.map(p => p[0]), lat = points.map(p => p[1]);
  const box = [[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]];
  if (box[1][0] - box[0][0] < .3 && box[1][1] - box[0][1] < .3) {
    map.easeTo({ center: [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2], zoom: 9.5, duration });
  } else map.fitBounds(box, { padding: padding(whole), duration, maxZoom: 12 });
}
/** The stops around [from] worth seeing together (GeoMath.cluster): the nearest join first, while the group stays small. */
function cluster(points, from) {
  const group = [from], rest = points.filter(p => p !== from);
  for (;;) {
    const next = rest.filter(p => group.every(q => haversineKm(p, q) <= 1500))
      .map(p => [Math.min(...group.map(q => haversineKm(p, q))), p]).sort((a, b) => a[0] - b[0])[0];
    if (!next || next[0] > 800) return group;
    group.push(next[1]); rest.splice(rest.indexOf(next[1]), 1);
  }
}
const ONE_STOP = 7.5;
/** The resting view: the latest stop with those near it. The whole trip could be half the globe. */
function fitHome(duration) {
  if (!trip.stops.length) return;
  const points = trip.stops.map(s => s.at), last = points[points.length - 1], group = cluster(points, last);
  if (group.every(p => haversineKm(p, last) < 2)) map.easeTo({ center: last, zoom: ONE_STOP, duration });
  else fit(group, duration, true);
}
/** Whether a journey is so long that the map zooms out until no photos show. */
function isFar([a, b]) {
  if (Math.abs(a[0] - b[0]) < .3 && Math.abs(a[1] - b[1]) < .3) return false;
  const c = map.cameraForBounds([[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]], { padding: padding(false) });
  return !!c && c.zoom < 5;
}

// ---------- the page of a stop or a route ----------
const SPOTS = [
  [], [[0, 10, -2]], [[-72, 16, -6], [72, 30, 5]], [[-88, 36, -8], [88, 46, 7], [0, -6, -1]],
  [[-74, -46, -6], [74, -34, 5], [-66, 70, 4], [70, 80, -5]],
  [[-80, -58, -7], [80, -48, 6], [0, 8, -1], [-72, 82, 4], [74, 92, -5]],
];
// The one in the middle goes last, so it lies on top.
const ORDER = [[], [0], [1, 0], [1, 0, 2], [1, 0, 3, 2], [1, 3, 0, 4, 2]];
let writing = 0, stopRide = null;

function fmtDate(iso) {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? iso : d.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });
}
function showStory(place, animate) {
  hideStory();
  const story = $('story'), stack = $('st-stack'), photos = place.photos.slice(0, place.isLeg ? 3 : 5);
  story.className = (animate ? 'animate' : '') + (place.isLeg ? ' riding' : '');
  stack.replaceChildren(...ORDER[photos.length].map((idx, turn) => {
    const p = photos[idx], [dx, dy, rot] = SPOTS[photos.length][idx], b = el('button', 'big pin');
    b.type = 'button';
    b.style.setProperty('--w', photos.length <= 3 ? '150px' : '120px');
    b.style.setProperty('--dx', dx + 'px'); b.style.setProperty('--dy', dy + 'px'); b.style.setProperty('--rot', rot + 'deg');
    b.style.setProperty('--wait', .55 + turn * .45 + 's');
    b.dataset.photo = p.id;
    b.append(picture(p), el('div', 'cap hand', p.caption));
    b.addEventListener('click', () => openViewer(place.photos, idx));
    return b;
  }));
  $('st-title').textContent = place.name;
  const first = place === trip.stops[0];
  $('st-sub').textContent = place.isLeg ? `${L.modes[place.mode]} · ${kmText(Math.max(1, place.km))}`
    : `${first ? L.start : L.route(L.modes[place.mode])} · ${fmtDate(place.date)}`;
  $('st-icon').innerHTML = place.isLeg || first ? '' : vehicleSvg(place.mode);
  $('st-icon').hidden = place.isLeg || first;
  $('st-ride').hidden = !place.isLeg;
  story.hidden = false;
  showHearts();
  writeNote(place.note, animate && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  fitStory();
  if (place.isLeg) stopRide = ride($('st-ride'), place.mode);
}
function hideStory() {
  clearInterval(writing);
  if (stopRide) { stopRide(); stopRide = null; }
  $('story').hidden = true;
}
/** Photos shrink rather than hide behind the vehicle or the card when the screen is small. */
function fitStory() {
  if ($('story').hidden) return;
  const area = $('st-photos').getBoundingClientRect(), n = $('st-stack').children.length;
  // How tall the photos are together, and how far their middle lies below the middle of the stack.
  const [tall, low] = [[1, 0], [215, 10], [245, 23], [270, 20], [335, 17], [365, 17]][n];
  const k = clamp(Math.min(area.height / tall, area.width / 340), .3, 1.25);
  $('st-stack').style.transform = `translateY(${-low * k}px) scale(${k})`;
}
/** Writes the note letter by letter. The card has its full height from the start, so nothing moves. */
function writeNote(text, animate) {
  const box = $('st-note');
  box.hidden = !text;
  box.scrollTop = 0;
  if (!animate || !text) { box.textContent = text; return; }
  const written = document.createTextNode(''), rest = el('span', 'unwritten', text);
  box.replaceChildren(written, rest);
  const per = clamp(6000 / text.length, 14, 42), start = performance.now() + 1400;
  writing = setInterval(() => {
    const n = clamp(Math.floor((performance.now() - start) / per), 0, text.length);
    written.data = text.slice(0, n); rest.textContent = text.slice(n);
    if (n >= text.length) clearInterval(writing);
  }, 30);
}
function openPage(place) {
  if (playback || page) return;
  page = place;
  showStory(place, true);
  openLayer('page', () => { page = null; hideStory(); renderButtons(); });
  renderButtons();
  map.easeTo({ center: place.isLeg ? place.mid : place.at, duration: 500 });
}

// ---------- the moving vehicle on a route's page (RidingVehicle.kt) ----------
function ride(canvas, mode) {
  const g = canvas.getContext('2d'), img = new Image(), boat = mode === 'BOAT', flying = mode === 'PLANE' || mode === 'OTHER';
  img.src = `art/${boat ? 'BOAT_HULL' : mode}.webp`;
  const start = performance.now(), white = 'rgba(255,255,255,.8)', soft = 'rgba(255,255,255,.33)';
  const mod = (a, n) => ((a % n) + n) % n;
  let W, H, on = true;
  const stroke = (color, width) => { g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.stroke(); };
  const wave = (t, row) => {
    const y = H - (12 - row * 7), long = 34 + row * 10, shift = t * (40 - row * 12);
    g.beginPath();
    for (let x = 0; x <= W + 4; x += 4) g.lineTo(x, y + Math.sin((x + shift) / long * 2 * Math.PI) * 3);
  };
  const dashes = (t, speed, dash, gap, color) => {
    g.beginPath();
    for (let x = -mod(t * speed, dash + gap); x < W; x += dash + gap) { g.moveTo(x, H - 4); g.lineTo(x + dash, H - 4); }
    stroke(color, 4);
  };
  const clouds = (t, speed) => {
    g.fillStyle = soft;
    for (const [at, height, big, pace] of [[.1, .2, 1, 1], [.45, .72, 1.3, 1.4], [.8, .4, .8, .7]]) {
      const x = mod(at * (W + 140) - t * speed * pace, W + 140) - 70, y = height * H, r = 11 * big;
      g.beginPath(); // one shape, so the puffs do not darken where they overlap
      for (const [dx, dy, k] of [[0, 0, 1], [1.3, -.4, 1.35], [2.7, 0, 1]]) { g.moveTo(x + r * dx + r * k, y + r * dy); g.arc(x + r * dx, y + r * dy, r * k, 0, 7); }
      g.fill();
    }
  };
  const frame = () => {
    if (!on) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const t = (performance.now() - start) / 1000, w = H * 2.24, x = (W - w) / 2, ready = img.complete && img.naturalWidth;
    if (flying) clouds(t, mode === 'PLANE' ? 70 : 22);
    if (boat) {
      if (ready) {
        // Rocks gently and is cut off along the front wave, so it sits in the water.
        g.save();
        wave(t, 0); g.lineTo(W + 4, -H); g.lineTo(0, -H); g.clip();
        g.translate(W / 2, H * .85); g.rotate(Math.sin(t * 1.7) * 2.2 * Math.PI / 180); g.translate(-W / 2, -H * .85);
        g.drawImage(img, x, H - 9 - .79 * H + Math.sin(t * 2.3) * 1.5, w, H);
        g.restore();
      }
      wave(t, 0); stroke('#9CCBE8', 3);
      wave(t, 1); stroke('rgba(156,203,232,.53)', 3);
    } else if (ready) {
      const f = Math.floor(t / 1.2 * 16) % 16, fw = img.naturalWidth / 16;
      const y = flying ? Math.sin(t * 1.8) * 3 : { WALK: -.01, TRAIN: .09 }[mode] ?? .08;
      g.drawImage(img, f * fw, 0, fw, img.naturalHeight, x, flying ? y : y * H, w, H);
    }
    if (mode === 'TRAIN') {
      g.fillStyle = soft;
      for (let i = -mod(t * 130, 22); i < W; i += 22) g.fillRect(i, H - 6, 9, 5);
      g.beginPath(); g.moveTo(0, H - 8); g.lineTo(W, H - 8); stroke(white, 3);
    } else if (mode === 'WALK') dashes(t, 30, 5, 9, soft);
    else if (!boat && !flying) dashes(t, 110, 24, 20, white);
    requestAnimationFrame(frame);
  };
  frame();
  return () => { on = false; };
}

// ---------- playback ----------
class Stopped extends Error {}
const check = signal => { if (signal.aborted) throw new Stopped(); };
function wait(ms, signal) {
  return new Promise((ok, no) => {
    if (signal.aborted) { no(new Stopped()); return; }
    const end = () => { clearTimeout(timer); no(new Stopped()); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', end); ok(); }, ms);
    signal.addEventListener('abort', end, { once: true });
  });
}
/** Seconds a leg takes to draw: by vehicle, a little longer for longer routes. */
const legSeconds = l => ({ WALK: 4.6, BIKE: 4, MOTORBIKE: 3, CAR: 3.2, BUS: 3.4, TRAIN: 2.8, BOAT: 3.6, PLANE: 2.4, OTHER: 3 })[l.mode] * clamp(.75 + Math.sqrt(l.km) / 60, .75, 1.5);

async function drive(leg, from, to, ms, signal) {
  const start = performance.now();
  for (;;) {
    const now = await new Promise(requestAnimationFrame);
    check(signal);
    const f = clamp((now - start) / ms, 0, 1);
    drawLive(leg, from + (to - from) * ease(f));
    if (f >= 1) return;
  }
}
/** Shows the page of [place] and waits until the viewer presses Continue. */
async function linger(place, signal) {
  check(signal);
  const me = playback;
  let end;
  await new Promise((ok, no) => {
    end = () => no(new Stopped());
    signal.addEventListener('abort', end, { once: true });
    me.story = { place, done: ok };
    me.bare = false;
    showStory(place, true);
    renderButtons();
  }).finally(() => {
    signal.removeEventListener('abort', end);
    me.story = null;
    // A photo opened from this page goes with it.
    hideStory();
    if (playback === me) renderButtons();
  });
}
function toggleStory() {
  playback.bare = !playback.bare;
  if (playback.bare) hideStory(); else showStory(playback.story.place, false);
  renderButtons();
}
/** The Skip button, and a tap on the map: what is moving right now is cut short. */
function skipPart() {
  if (playback && !playback.story && playback.leg) playback.leg.abort();
}
/** A tap beside the photos of a page: everything is there at once. */
$('story').addEventListener('click', e => {
  const place = page || (playback && playback.story && playback.story.place);
  if (!place || e.target.closest('.big') || !$('story').classList.contains('animate')) return;
  $('story').classList.remove('animate');
  clearInterval(writing);
  writeNote(place.note, false);
});
function stopPlayback() {
  if (playback) playback.run.abort();
}
const hasStory = place => place.photos.length > 0 || !!place.note;

/** Runs one part that the Skip button can cut short, also inside another one. Returns true when it was. */
async function skippable(run, part) {
  const ctl = new AbortController(), chain = () => ctl.abort();
  check(run);
  run.addEventListener('abort', chain, { once: true });
  const around = playback.leg;
  playback.leg = ctl;
  renderButtons();
  try {
    await part(ctl.signal);
    return false;
  } catch (e) {
    if (!(e instanceof Stopped) || run.aborted) throw e;
    return true;
  } finally {
    run.removeEventListener('abort', chain);
    if (playback) { playback.leg = around; renderButtons(); }
  }
}

/** Plays the trip from leg [fromLeg]: 0 is everything, later ones only the new part. */
async function play(fromLeg) {
  if (playback || trip.legs.length <= fromLeg) return;
  const run = new AbortController(), signal = run.signal;
  playback = { run, leg: null, story: null, bare: false };
  hideStatus();
  for (const m of new Set(trip.legs.slice(fromLeg).map(l => l.mode))) new Image().src = `art/${m}.webp`;
  /** After [pause] the photos of [place] are stamped on; skipping puts them there at once. */
  const stamp = async (place, pause, s) => {
    const cut = await skippable(s, async s => { await wait(pause, s); updateReached(place); await wait(700, s); });
    if (cut) { holding = null; updateReached(); }
  };
  const arrive = async (place, pause) => {
    holding = place;
    updateReached();
    try { await stamp(place, pause, signal); } finally { holding = null; }
    if (hasStory(place)) await linger(place, signal); else await skippable(signal, s => wait(2500, s));
  };
  try {
    reached = { stops: fromLeg + 1, legs: fromLeg };
    drawLines(); updateReached(); renderButtons();
    if (fromLeg === 0) {
      map.easeTo({ center: trip.stops[0].at, zoom: 7.5, duration: 800 });
      await arrive(trip.stops[0], 900);
    }
    for (let i = fromLeg; i < trip.legs.length; i++) {
      const l = trip.legs[i], frame = [l.from.at, l.to.at], ms = legSeconds(l) * 1000;
      const skipped = await skippable(signal, async s => {
        fit(frame, 900);
        await wait(950, s);
        if (hasStory(l)) {
          await drive(l, 0, .5, ms * .6, s);
          reached.also = l; // its photos are on the map from here on
          await stamp(l, 0, s);
          await linger(l, s);
          await drive(l, .5, 1, ms * .6, s);
        } else await drive(l, 0, 1, ms, s);
      });
      drawLive(null);
      reached = { stops: i + 2, legs: i + 1 };
      drawLines();
      // After a flight across the world the map comes in to where it landed.
      const far = isFar(frame);
      if (far) map.easeTo({ center: l.to.at, zoom: ONE_STOP, duration: 1100 }); else if (skipped) fit(frame, 400);
      await arrive(trip.stops[i + 1], far ? 1150 : skipped ? 420 : 0);
    }
    fitHome(1000);
  } catch (e) {
    if (!(e instanceof Stopped)) throw e;
  } finally {
    playback = null; reached = null;
    drawLive(null); drawLines(); updateReached(); renderButtons();
    idle();
  }
}

// ---------- album of the whole trip ----------
const TILTS = [-3, 2, -1.5, 2.5, -2.5, 1.5];
/** What came since the album was last opened, by name. Nothing the very first time, when all of it would be new. */
function albumNews() {
  const key = 'album-' + trip.id, before = memory.get(key);
  const now = trip.album.flatMap(p => ['h:' + p.id, ...(p.note ? ['n:' + p.id] : []), ...p.photos.map(f => 'p:' + f.id)]);
  memory.set(key, now.join(' '));
  if (before === null) return new Set();
  const old = new Set(before.split(' '));
  return new Set(now.filter(k => !old.has(k)));
}
/**
 * Lets new parts of the album appear one after the other as they come into view, like a page being
 * written: text letter by letter, photos landing. Everything keeps its full room, so nothing moves.
 */
function writer(album) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const jobs = new Map();
  let free = performance.now() + 350;
  const writeOut = (node, ms) => {
    const box = node.querySelector('span') || node, whole = box.textContent, done = document.createTextNode(''), rest = el('span', 'unwritten', whole);
    box.replaceChildren(done, rest);
    const begun = performance.now(), timer = setInterval(() => {
      const n = clamp(Math.floor((performance.now() - begun) / ms * whole.length), 0, whole.length);
      done.data = whole.slice(0, n); rest.textContent = whole.slice(n);
      if (n >= whole.length || !node.isConnected) clearInterval(timer);
    }, 30);
  };
  const seen = new IntersectionObserver(found => {
    for (const { target, isIntersecting } of found) {
      const job = isIntersecting && jobs.get(target);
      if (!job) continue;
      jobs.delete(target); seen.unobserve(target);
      const now = performance.now(), at = clamp(free, now, now + 4000);
      free = at + job.slot;
      setTimeout(job.run, at - now);
    }
  }, { root: album });
  return (node, kind, slot) => {
    node.classList.add('new');
    jobs.set(node, {
      slot,
      run: () => {
        if (kind === 'text') writeOut(node, slot);
        node.classList.add(kind);
      },
    });
    seen.observe(node);
  };
}
function openAlbum() {
  const album = $('album'), sheet = el('div', 'page');
  const all = trip.album.flatMap(place => place.photos.map(p => ({ ...p, place: place.name })));
  album.replaceChildren(el('div', 'paper-grain'), sheet);
  const cross = button({ name: 'CLOSE', label: L.close, cls: 'corner' }, back);
  album.append(cross);
  sheet.append(el('h1', '', trip.title), el('p', 'soft', L.photos(all.length)));
  let at = 0, firstNew = null, heading = null;
  const news = albumNews(), write = writer(album);
  /** Something on the page that is written or stamped on when it is new. */
  const add = (key, node, kind, slot) => {
    sheet.append(node);
    if (!news.has(key)) return;
    firstNew = firstNew || heading;
    write(node, kind, slot);
  };
  const row = (photos, cls) => {
    const r = el('div', 'prints ' + cls);
    photos.forEach(p => {
      const i = at++, b = el('button', 'print');
      b.type = 'button';
      b.style.transform = `rotate(${TILTS[i % 6] * (cls === 'one' ? .5 : .8)}deg)`;
      b.dataset.photo = p.id;
      b.append(picture(p, true), el('div', 'cap hand', p.caption));
      b.addEventListener('click', () => openViewer(all, i));
      r.append(b);
      if (news.has('p:' + p.id)) { firstNew = firstNew || heading; write(b, 'land', 300); }
    });
    sheet.append(r);
  };
  for (const place of trip.album) {
    const p = place.photos;
    if (place.isLeg) {
      const h = el('h3');
      h.innerHTML = vehicleSvg(place.mode);
      h.append(el('span', '', place.name));
      heading = h;
      add('h:' + place.id, h, 'text', 600);
    } else {
      heading = el('h2', '', place.name);
      add('h:' + place.id, heading, 'text', 500);
      add('h:' + place.id, el('p', 'soft', fmtDate(place.date)), 'fade', 200);
    }
    if (place.note) add('n:' + place.id, el('p', 'hand note', place.note), 'text', clamp(place.note.length * 28, 500, 2600));
    if (!place.isLeg) { const by = el('div', 'by'); by.dataset.stop = place.id; by.hidden = true; sheet.append(by); }
    if (place.isLeg) for (let i = 0; i < p.length; i += 3) row(p.slice(i, i + 3), 'route');
    else {
      // Two by two, with a large first one when the number is odd.
      const odd = p.length % 2;
      if (odd) row(p.slice(0, 1), 'one');
      for (let i = odd; i < p.length; i += 2) row(p.slice(i, i + 2), '');
    }
  }
  album.hidden = false;
  // The first time after an update it opens where the new part is.
  album.scrollTop = firstNew ? firstNew.getBoundingClientRect().top - album.getBoundingClientRect().top - 24 : 0;
  showHearts();
  openLayer('album', () => { album.hidden = true; album.replaceChildren(); });
}

// ---------- full-screen photos ----------
let viewed = { photos: [], i: -1 };
function openViewer(photos, start) {
  const pages = $('v-pages'), many = photos.length > 1;
  viewed = { photos, i: -1 };
  pages.replaceChildren(...photos.map(p => {
    const d = el('div', 'v-page');
    if (p.url) { const im = el('img'); im.alt = p.caption; d.append(im); } else { const e = el('div', 'emoji', p.emoji); e.style.background = p.tint; d.append(e); }
    if (p.caption) d.append(el('p', 'hand', p.caption));
    return d;
  }));
  $('v-dots').replaceChildren(...(many && photos.length <= 10 ? photos.map(() => el('i')) : []));
  $('v-prev').hidden = $('v-next').hidden = !many;
  $('viewer').hidden = false;
  pages.scrollLeft = start * pages.clientWidth;
  onViewed(start);
  openLayer('viewer', () => { $('viewer').hidden = true; pages.replaceChildren(); });
}
function onViewed(i) {
  const { photos } = viewed;
  if (i === viewed.i || !photos[i]) return;
  viewed.i = i;
  $('v-count').textContent = [`${i + 1} / ${photos.length}`, photos[i].place].filter(Boolean).join('  ·  ');
  [...$('v-dots').children].forEach((d, k) => d.classList.toggle('on', k === i));
  showHearts();
  // Only the photo on the screen and its neighbours are downloaded.
  for (const k of [i, i + 1, i - 1]) {
    const im = photos[k] && photos[k].url && $('v-pages').children[k].querySelector('img');
    if (im && !im.src) im.src = photos[k].url;
  }
}
const stepViewer = d => { const p = $('v-pages'); p.scrollTo({ left: clamp(viewed.i + d, 0, viewed.photos.length - 1) * p.clientWidth, behavior: 'smooth' }); };
$('v-pages').addEventListener('scroll', () => { const p = $('v-pages'); if (p.clientWidth) onViewed(Math.round(p.scrollLeft / p.clientWidth)); }, { passive: true });
{
  const plain = (cls, id, label, path, act) => {
    const b = el('button', cls);
    b.type = 'button'; b.id = id; b.setAttribute('aria-label', label);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    b.addEventListener('click', act);
    return b;
  };
  $('v-top').append(plain('plain', 'v-close', L.close, ICONS.CLOSE, back));
  $('viewer').append(plain('step', 'v-prev', L.prev, 'M15 5l-7 7 7 7', () => stepViewer(-1)), plain('step', 'v-next', L.next, 'M9 5l7 7-7 7', () => stepViewer(1)));
}
$('st-heart').addEventListener('click', e => { e.stopPropagation(); const at = page || (playback && playback.story && playback.story.place); if (at) toggleHeart(at.id); });
$('v-heart').addEventListener('click', () => { const p = viewed.photos[viewed.i]; if (p) toggleHeart(p.id); });
addEventListener('keydown', e => {
  if (e.key !== 'Escape' && e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { if (layers.length) back(); else stopPlayback(); }
  if (!$('viewer').hidden && e.key === 'ArrowLeft') stepViewer(-1);
  if (!$('viewer').hidden && e.key === 'ArrowRight') stepViewer(1);
});
addEventListener('resize', () => {
  fitStory();
  if (!$('viewer').hidden) $('v-pages').scrollLeft = viewed.i * $('v-pages').clientWidth;
});

// ---------- show a trip ----------
function show(row, first) {
  trip = buildTrip(row); updatedAt = row.updated_at;
  renderHeader();
  drawLines(); buildMarkers(); renderButtons();
  if (first) fitHome(0);
  if (!trip.stops.length) showStatus(L.empty, !first);
  idle();
}
async function refresh(first) {
  try {
    const row = await fetchTrip();
    if (!row) { showStatus(L.notFound); return; }
    if (trip && trip.stops.length) hideStatus();
    if (!first && row.updated_at === (newer || { updated_at: updatedAt }).updated_at) { renderHeader(); return; }
    if (first) hideStatus();
    // Not under a playback or an open page; it is shown once that is closed.
    if (playback || layers.length) newer = row; else show(row, first);
  } catch (e) {
    showStatus(L.offline, !!trip);
  }
}

async function start() {
  dressPage();
  if (!token) { showStatus(L.noLink); return; }
  showStatus(L.loading);
  map = new maplibregl.Map({
    container: 'map', center: [2.5, 46.6], zoom: 4,
    attributionControl: false, dragRotate: false, pitchWithRotate: false, maxPitch: 0,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  map.on('zoom', updateScale);
  map.on('moveend', declutter);
  map.on('click', e => {
    if (playback) { skipPart(); return; }
    if (!trip || !map.getLayer('stops-halo')) return;
    const { x, y } = e.point, hit = map.queryRenderedFeatures([[x - 22, y - 22], [x + 22, y + 22]], { layers: ['stops-halo'] });
    // The nearest one, when several are close together.
    const near = hit.map(f => placeById(f.properties.id)).filter(Boolean)
      .map(s => { const p = map.project(s.at); return [Math.hypot(p.x - x, p.y - y), s]; }).sort((a, b) => a[0] - b[0])[0];
    if (near) { openPage(near[1]); return; }
    // Without its vehicle a route is opened by tapping its line.
    if (!hidden.has('vehicles')) return;
    const lines = map.queryRenderedFeatures([[x - 12, y - 12], [x + 12, y + 12]], { layers: MODES.map(m => `legs-${m}-0`) });
    const leg = lines.length && placeById(lines[0].properties.id);
    if (leg) openPage(leg);
  });
  // The trip does not wait for the map: with a slow map server its photos and pages already work.
  const styled = applyStyle().catch(() => showStatus(L.offline, !!trip));
  await Promise.race([styled, new Promise(r => setTimeout(r, 4000))]);
  await refresh(true);
  syncHearts();
  setInterval(() => { if (!document.hidden) { refresh(!trip); syncHearts(); } }, REFRESH_MS);
  // Keep the "updated x ago" text fresh.
  setInterval(() => { if (trip) renderHeader(); }, 30000);
}
// Another link opened in the same tab.
addEventListener('hashchange', () => location.reload());
start();
