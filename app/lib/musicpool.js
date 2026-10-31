// Builds a pool of songs for the music games from genre/decade searches
// and the user's own playlists, with include/exclude per genre.
import fs from 'node:fs';
import * as spotify from './spotify.js';

// Well-known hits (title, artist, original year), so the music games use
// songs everybody knows. `nl` marks Dutch hits.
const HITS = JSON.parse(fs.readFileSync(new URL('../data-seed/hits.json', import.meta.url), 'utf8'));

// Song sets for the Popquiz and Intro raden. `filter` picks from data-seed/hits.json;
// `look` = only shown in looks of that party (like the themed pubquiz sets).
const tagged = (tag) => (h) => h.tags?.includes(tag);
const decade = (d) => (h) => h.year >= d && h.year < d + 10 && !h.tags?.includes('kids');
// the general sets leave out children's songs and German schlager
const general = (h) => !h.tags?.some((t) => t === 'kids' || t === 'oktoberfest');
export const MUSIC_SETS = [
  { id: 'hits', nl: 'Bekende hits', en: 'Well-known hits', nlInfo: 'Klassiekers en hits die iedereen kent', enInfo: 'Classics and hits everybody knows', filter: general },
  { id: 'nlhits', nl: 'Hollandse hits', en: 'Dutch hits', nlInfo: 'Alleen Nederlandse artiesten', enInfo: 'Dutch artists only', filter: (h) => h.nl },
  { id: 'nltalig', nl: 'Nederlandstalig', en: 'Sung in Dutch', nlInfo: 'Alleen nummers in het Nederlands', enInfo: 'Songs in Dutch only', filter: tagged('nltalig') },
  ...[1960, 1970, 1980, 1990, 2000, 2010, 2020].map((d) => ({
    id: `d${d}`, nl: `Jaren ${String(d).slice(2)}`, en: `The ${String(d).slice(2)}s`,
    nlInfo: `Hits uit ${d}–${d + 9}`, enInfo: `Hits from ${d}–${d + 9}`, filter: decade(d),
  })),
  { id: 'party', nl: 'Feest & après-ski', en: 'Party & après-ski', nlInfo: 'Meezingers, carnaval en après-ski', enInfo: 'Sing-alongs, carnival and après-ski', filter: tagged('party') },
  { id: 'onehit', nl: 'One-hit wonders', en: 'One-hit wonders', nlInfo: 'Eén grote hit en daarna…', enInfo: 'One big hit and then…', filter: tagged('onehit') },
  { id: 'film', nl: 'Film & tv', en: 'Film & TV', nlInfo: 'Nummers uit films en series', enInfo: 'Songs from films and TV', filter: tagged('film') },
  { id: 'eurovision', nl: 'Songfestival', en: 'Eurovision', nlInfo: 'Winnaars en klassiekers van het Songfestival', enInfo: 'Eurovision winners and classics', filter: tagged('eurovision') },
  { id: 'halloween', nl: '🎃 Griezelhits', en: '🎃 Spooky hits', nlInfo: 'Halloween-nummers', enInfo: 'Halloween songs', filter: tagged('halloween'), look: 'spooky' },
  { id: 'oktoberfest', nl: '🍺 Wiesn-hits', en: '🍺 Oktoberfest hits', nlInfo: 'Schlagers, Austropop en tentkrakers', enInfo: 'Schlager, Austropop and tent anthems', filter: tagged('oktoberfest'), look: 'oktoberfest' },
  { id: 'newyear', nl: '🥂 Oud & Nieuw', en: '🥂 New Year', nlInfo: 'Feestnummers voor de jaarwisseling', enInfo: 'Party songs for New Year', filter: tagged('newyear'), look: 'newyear' },
  { id: 'summer', nl: '🌴 Zomerhits', en: '🌴 Summer hits', nlInfo: 'Zon, zee en tropische hits', enInfo: 'Sun, sea and tropical hits', filter: tagged('summer'), look: ['tiki', 'summer'] },
  { id: 'kids', nl: '🧸 Kinderhits', en: '🧸 Kids hits', nlInfo: 'Disney, tekenfilms en kinderhits', enInfo: 'Disney, cartoons and kids hits', filter: tagged('kids'), look: 'kinderfeest' },
  { id: 'spotify', nl: 'Zelf kiezen', en: 'Choose yourself', nlInfo: 'Genres, decennia en eigen playlists via Spotify', enInfo: 'Genres, decades and own playlists via Spotify' },
];
// what the screen gets (no functions)
export const musicSetsForScreen = () => MUSIC_SETS.map(({ filter, ...x }) => x);

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Finds one hit on Spotify (best effort)
async function resolveHit(h) {
  const want = norm(h.artist).split(' ').find((w) => w.length > 2) || norm(h.artist);
  const pickFrom = (list) => list.find((x) => norm(x.artist).includes(want) && !JUNK.test(x.title)) || list.find((x) => norm(x.artist).includes(want));
  let t = pickFrom(await spotify.searchTracks(`track:${h.title} artist:${h.artist}`, { count: 10 }).catch(() => []));
  // field search can miss on punctuation; try a plain search too
  if (!t) t = pickFrom(await spotify.searchTracks(`${h.title.replace(/[()'.!]/g, ' ')} ${h.artist}`, { count: 10 }).catch(() => []));
  return t ? { ...t, title: cleanTitle(t.title), mainArtist: h.artist, year: h.year, compilation: false } : null;
}

/**
 * Pool from the hits list. Only the songs that will be played are looked up
 * on Spotify; the rest serve as answer options (no uri).
 */
export async function hitsPool({ set = 'hits', need = 20 }) {
  const filter = MUSIC_SETS.find((x) => x.id === set)?.filter || general;
  const list = shuffle(HITS.filter(filter).map((h) => ({ ...h, mainArtist: h.artist })));
  const playable = [];
  let i = 0;
  while (playable.length < need && i < list.length) {
    const batch = list.slice(i, i + 6);
    i += batch.length;
    const found = await Promise.all(batch.map(resolveHit));
    for (const t of found) if (t) playable.push(t);
  }
  const used = new Set(playable.map((t) => `${t.title}|${t.mainArtist}`));
  const rest = list.slice(i).filter((h) => !used.has(`${h.title}|${h.mainArtist}`)).map((h) => ({ ...h, uri: null }));
  return [...playable, ...rest];
}

export const GENRES = [
  { id: 'pop', label: 'Pop', queries: ['genre:pop'] },
  { id: 'rock', label: 'Rock', queries: ['genre:rock', 'genre:"classic rock"'] },
  { id: 'nl', label: 'Nederlandstalig', queries: ['genre:"dutch pop"', 'genre:nederpop', 'genre:levenslied'] },
  { id: 'dance', label: 'Dance', queries: ['genre:dance', 'genre:edm'] },
  { id: 'hiphop', label: 'Hiphop', queries: ['genre:hip-hop', 'genre:rap'] },
  { id: 'rnb', label: 'R&B / Soul', queries: ['genre:r&b', 'genre:soul'] },
  { id: 'disco', label: 'Disco / Funk', queries: ['genre:disco', 'genre:funk'] },
  { id: 'indie', label: 'Indie', queries: ['genre:indie', 'genre:"indie rock"'] },
  { id: 'metal', label: 'Metal', queries: ['genre:metal', 'genre:"hard rock"'] },
  { id: 'country', label: 'Country', queries: ['genre:country'] },
  { id: 'latin', label: 'Latin', queries: ['genre:latin', 'genre:reggaeton'] },
  { id: 'jazz', label: 'Jazz / Swing', queries: ['genre:jazz', 'genre:swing'] },
];

export const DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020].map((d) => ({
  id: String(d),
  label: `${String(d).slice(2)}s`,
  range: `year:${d}-${d + 9}`,
}));

const JUNK = /\b(karaoke|instrumental|live|remix|mix|acoustic|cover|tribute|8d|sped up|slowed|demo)\b/i;
const COMPILATION = /\b(greatest|hits|best of|collection|essentials?|anthology|deluxe|compilation|the very best|jaren|top 2000|years)\b/i;

// "Song - Remastered 2011" -> "Song"
export const cleanTitle = (t) =>
  t
    .replace(/\s*[-–]\s*(\d{4}\s*)?(remaster(ed)?|mono|stereo|single version|radio edit|original mix|version)\b.*$/i, '')
    .replace(/\s*\((\d{4}\s*)?(remaster(ed)?|mono|stereo|single version|radio edit|from .*)\)\s*$/i, '')
    .trim();

const key = (t) => `${cleanTitle(t.title).toLowerCase()}|${t.mainArtist.toLowerCase()}`;
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * @param {object} o
 * @param {Record<string,'in'|'out'>} o.genres  chip states; none 'in' = all except 'out'
 * @param {string[]} o.decades                  empty = all decades
 * @param {string[]} o.playlists                own playlist ids
 * @param {number} o.min                        tracks needed
 */
export async function buildPool({ genres = {}, decades = [], playlists = [], min = 40 }) {
  const included = GENRES.filter((g) => genres[g.id] === 'in');
  const usable = (included.length ? included : GENRES).filter((g) => genres[g.id] !== 'out');
  const decs = decades.length ? DECADES.filter((d) => decades.includes(d.id)) : DECADES.filter((d) => d.id >= '1970');

  const tracks = new Map();
  const add = (list) => {
    for (const t of list) {
      if (JUNK.test(t.title) || !t.year) continue;
      const k = key(t);
      if (!tracks.has(k)) tracks.set(k, { ...t, title: cleanTitle(t.title), compilation: COMPILATION.test(t.album || '') });
    }
  };

  for (const id of playlists) add(await spotify.getPlaylistTracks(id).catch(() => []));

  // Only search when genres/decades are wanted on top of (or instead of) playlists
  const wantSearch = !playlists.length || included.length || decades.length;
  if (wantSearch && usable.length) {
    const combos = shuffle(usable.flatMap((g) => g.queries.map((q) => ({ q }))).flatMap(({ q }) => decs.map((d) => `${q} ${d.range}`)));
    const perQuery = Math.max(10, Math.ceil((min * 1.6) / combos.length / 10) * 10);
    for (const q of combos) {
      if (tracks.size >= min * 2) break;
      add(await spotify.searchTracks(q, { count: perQuery, startOffset: Math.floor(Math.random() * 3) * 10 }).catch(() => []));
    }
  }
  return shuffle([...tracks.values()]);
}

export async function getSourceOptions() {
  let playlists = [];
  try {
    playlists = await spotify.getMyPlaylists();
  } catch {
    // not logged in yet
  }
  return {
    genres: GENRES.map(({ id, label }) => ({ id, label })),
    decades: DECADES.map(({ id, label }) => ({ id, label })),
    playlists,
  };
}
