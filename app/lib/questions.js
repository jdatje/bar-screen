// Turns song pools and question banks into quiz questions.
// Every question: { kind, prompt, options[], answer, track?, audio?, reveal{title, sub}, category? }
import { buildPool, hitsPool } from './musicpool.js';
import { getLyrics } from './hooks.js';
import * as bank from './bank.js';

const shuffle = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const pick = (arr, n, exclude = () => false) => shuffle(arr.filter((x) => !exclude(x))).slice(0, n);

function withOptions(correct, distractors) {
  const options = shuffle([correct, ...distractors]);
  return { options, answer: options.indexOf(correct) };
}

const songLabel = (t) => `${t.title} — ${t.mainArtist}`;
const TEXT = {
  nl: { intro: 'Welk nummer hoor je?', year: 'In welk jaar kwam dit nummer uit?', artist: 'Wie zingt dit?', first: 'Welk nummer kwam als eerste uit?',
    decade: 'Uit welk decennium komt dit nummer?', title: 'Hoe heet dit nummer?', featured: (a) => `Wie zingt er mee met ${a}?`,
    oddone: (a) => `Drie van deze nummers zijn van ${a}. Welke niet?`, earlier: (o) => `Is dit nummer ouder of nieuwer dan "${o.title}" van ${o.mainArtist} (${o.year})?`,
    older: 'Ouder', newer: 'Nieuwer', lyric: (l) => `"${l}" — uit welk nummer komt deze zin?`, finish: (l) => `Hoe gaat deze zin verder? "${l} …"`,
    dec: (d) => `jaren ${String(d).slice(2)}`,
    tooFew: 'Te weinig nummers gevonden voor deze keuze. Kies meer genres of decennia.', tooFewHits: 'Te weinig nummers gevonden op Spotify. Is Spotify gekoppeld?' },
  en: { intro: 'Which song is this?', year: 'In which year was this song released?', artist: 'Who sings this?', first: 'Which song came out first?',
    decade: 'From which decade is this song?', title: "What's this song called?", featured: (a) => `Who sings along with ${a}?`,
    oddone: (a) => `Three of these songs are by ${a}. Which one isn't?`, earlier: (o) => `Is this song older or newer than "${o.title}" by ${o.mainArtist} (${o.year})?`,
    older: 'Older', newer: 'Newer', lyric: (l) => `"${l}" — which song is this line from?`, finish: (l) => `How does this line go on? "${l} …"`,
    dec: (d) => `the ${String(d).slice(2)}s`,
    tooFew: 'Not enough songs found for this choice. Pick more genres or decades.', tooFewHits: 'Not enough songs found on Spotify. Is Spotify linked?' },
};
let T = TEXT.nl;
const reveal = (t) => ({ title: t.title, sub: `${t.artist}${t.year ? ` · ${t.year}` : ''}`, art: t.art });

// ---------- Intro raden ----------
// mode: 'intro' (from the start), 'chorus' (a piece from the middle), 'speed' (3-second clips)
let introMode = 'intro';
function introQuestion(t, pool) {
  // distractors: prefer the same decade, never the same artist
  const decade = Math.floor(t.year / 10);
  let others = pick(pool, 3, (o) => o === t || o.mainArtist === t.mainArtist || Math.floor(o.year / 10) !== decade);
  if (others.length < 3) others = pick(pool, 3, (o) => o === t || o.mainArtist === t.mainArtist);
  return {
    kind: 'intro',
    prompt: T.intro,
    ...withOptions(songLabel(t), others.map(songLabel)),
    track: t,
    audio: introMode === 'chorus' ? 'hook' : 'intro',
    clip: introMode === 'speed' ? 3 : undefined,
    reveal: reveal(t),
  };
}

// ---------- Popquiz (music trivia) ----------
function yearQuestion(t) {
  const offsets = shuffle([-6, -4, -3, -2, 2, 3, 4, 6]).slice(0, 3);
  const thisYear = new Date().getFullYear();
  const years = offsets.map((o) => t.year + o).map((y) => (y > thisYear ? y - 10 : y));
  return {
    kind: 'year',
    prompt: T.year,
    ...withOptions(String(t.year), years.map(String)),
    track: t,
    audio: 'hook',
    reveal: reveal(t),
  };
}

function artistQuestion(t, pool) {
  const artists = [...new Set(pool.map((o) => o.mainArtist))].filter((a) => a !== t.mainArtist);
  return {
    kind: 'artist',
    prompt: T.artist,
    ...withOptions(t.mainArtist, pick(artists, 3)),
    track: t,
    audio: 'hook',
    reveal: reveal(t),
  };
}

function firstQuestion(t, pool) {
  // 3 songs whose years are at least 3 apart; the oldest is correct
  const set = [t];
  for (const o of shuffle(pool)) {
    if (set.length === 3) break;
    if (!o.compilation && set.every((s) => Math.abs(s.year - o.year) >= 3 && s.mainArtist !== o.mainArtist)) set.push(o);
  }
  if (set.length < 3) return null;
  const oldest = set.reduce((a, b) => (a.year <= b.year ? a : b));
  return {
    kind: 'first',
    prompt: T.first,
    ...withOptions(songLabel(oldest), set.filter((s) => s !== oldest).map(songLabel)),
    track: oldest,
    audio: null,
    reveal: { title: oldest.title, sub: set.map((s) => `${s.title} (${s.year})`).join(' · '), art: oldest.art },
  };
}

// ---------- More popquiz types ----------
const decadeOf = (y) => Math.floor(y / 10) * 10;
const sameArtist = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();

function decadeQuestion(t) {
  const d = decadeOf(t.year);
  const all = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
  const near = all.filter((x) => x !== d).sort((a, b) => Math.abs(a - d) - Math.abs(b - d)).slice(0, 3);
  const options = [d, ...near].sort((a, b) => a - b);
  return { kind: 'decade', prompt: T.decade, options: options.map(T.dec), answer: options.indexOf(d), track: t, audio: 'hook', reveal: reveal(t) };
}

function titleQuestion(t, pool) {
  const decade = decadeOf(t.year);
  const ok = (o) => o !== t && !sameArtist(o.mainArtist, t.mainArtist) && o.title.toLowerCase() !== t.title.toLowerCase();
  let others = pick(pool, 3, (o) => !ok(o) || decadeOf(o.year) !== decade);
  if (others.length < 3) others = pick(pool, 3, (o) => !ok(o));
  if (others.length < 3) return null;
  return { kind: 'title', prompt: T.title, ...withOptions(t.title, others.map((o) => o.title)), track: t, audio: 'hook', reveal: reveal(t) };
}

// songs with a duet partner or featured artist (Spotify lists all artists)
function featuredQuestion(t, pool) {
  const artists = String(t.artist || '').split(',').map((a) => a.trim()).filter(Boolean);
  const guest = artists.find((a) => !sameArtist(a, t.mainArtist));
  if (!guest) return null;
  const others = [...new Set(pool.map((o) => o.mainArtist))].filter((a) => !artists.some((x) => sameArtist(x, a)));
  if (others.length < 3) return null;
  return { kind: 'featured', prompt: T.featured(t.mainArtist), ...withOptions(guest, pick(others, 3)), track: t, audio: 'hook', reveal: reveal(t) };
}

// three songs by one artist and this one: which doesn't belong?
function oddOneQuestion(t, pool) {
  const by = new Map();
  for (const o of pool) {
    if (sameArtist(o.mainArtist, t.mainArtist)) continue;
    const k = o.mainArtist.toLowerCase();
    if (!by.has(k)) by.set(k, []);
    if (!by.get(k).some((x) => x.title.toLowerCase() === o.title.toLowerCase())) by.get(k).push(o);
  }
  const groups = [...by.values()].filter((g) => g.length >= 3 && !g.some((o) => o.title.toLowerCase() === t.title.toLowerCase()));
  if (!groups.length) return null;
  const g = groups[Math.floor(Math.random() * groups.length)];
  return {
    kind: 'oddone',
    prompt: T.oddone(g[0].mainArtist),
    ...withOptions(t.title, pick(g, 3).map((o) => o.title)),
    track: t,
    audio: null,
    reveal: reveal(t),
  };
}

function earlierQuestion(t, pool) {
  if (t.compilation) return null;
  const o = pick(pool, 1, (x) => x === t || x.compilation || sameArtist(x.mainArtist, t.mainArtist) || Math.abs(x.year - t.year) < 2)[0];
  if (!o) return null;
  const older = t.year < o.year;
  return {
    kind: 'earlier',
    prompt: T.earlier(o),
    options: [T.older, T.newer],
    answer: older ? 0 : 1,
    track: t,
    audio: 'hook',
    reveal: { title: t.title, sub: `${t.artist} · ${t.year} — ${o.title} · ${o.year}`, art: t.art },
  };
}

// lyrics (LRCLIB, fetched when the quiz is made): a line from the song
const normText = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function usableLines(t, lyrics) {
  const lines = (lyrics?.synced?.length ? lyrics.synced.map((l) => l.text) : String(lyrics?.plain || '').split('\n')).map((l) => l.trim());
  const title = normText(t.title.replace(/\(.*\)/g, ''));
  const seen = new Set();
  return lines.filter((l, i) => {
    const n = normText(l);
    const words = n.split(' ').length;
    if (i === 0 || words < 5 || words > 14 || seen.has(n) || (title.length > 2 && n.includes(title)) || /^\[|♪/.test(l)) return false;
    seen.add(n);
    return true;
  });
}
function lyricQuestion(t, pool, lyrics) {
  const lines = usableLines(t, lyrics);
  if (!lines.length) return null;
  const line = lines[Math.floor(Math.random() * lines.length)];
  const decade = decadeOf(t.year);
  let others = pick(pool, 3, (o) => o === t || sameArtist(o.mainArtist, t.mainArtist) || decadeOf(o.year) !== decade);
  if (others.length < 3) others = pick(pool, 3, (o) => o === t || sameArtist(o.mainArtist, t.mainArtist));
  return { kind: 'lyric', prompt: T.lyric(line), ...withOptions(songLabel(t), others.map(songLabel)), track: t, audio: null, reveal: reveal(t) };
}
function finishQuestion(t, pool, lyrics) {
  const lines = usableLines(t, lyrics).filter((l) => l.split(/\s+/).length >= 6);
  if (lines.length < 4) return null;
  const line = lines[Math.floor(Math.random() * lines.length)];
  const words = line.split(/\s+/);
  const cut = Math.ceil(words.length / 2);
  const start = words.slice(0, cut).join(' ');
  const end = words.slice(cut).join(' ');
  const endings = [...new Set(lines.filter((l) => l !== line).map((l) => { const w = l.split(/\s+/); return w.slice(Math.ceil(w.length / 2)).join(' '); }))]
    .filter((e) => normText(e) !== normText(end));
  if (endings.length < 3) return null;
  return { kind: 'finish', prompt: T.finish(start), ...withOptions(end, pick(endings, 3)), track: t, audio: null, reveal: reveal(t) };
}

export async function musicQuestions(type, settings, count) {
  T = TEXT[settings.lang] || TEXT.nl;
  const set = settings.set || 'hits';
  const pool =
    set === 'spotify'
      ? await buildPool({ genres: settings.genres, decades: settings.decades, playlists: settings.playlists, min: Math.max(30, count + 10) })
      : await hitsPool({ set, need: count + 4 });
  if (pool.filter((t) => t.uri).length < Math.min(8, count)) throw new Error(set === 'spotify' ? T.tooFew : T.tooFewHits);

  const out = [];
  introMode = ['chorus', 'speed'].includes(settings.introMode) ? settings.introMode : 'intro';
  const types = type === 'popquiz' ? (settings.types?.length ? settings.types : POP_TYPES) : ['intro'];
  // lyric questions need the song texts: fetch them for the songs that will be played
  const lyricsOf = new Map();
  if (types.some((k) => k === 'lyric' || k === 'finish')) {
    const playable = pool.filter((t) => t.uri && t.id).slice(0, count + 6);
    await Promise.all(playable.map(async (t) => lyricsOf.set(t, await getLyrics(t).catch(() => null))));
  }
  const make = (kind, t) => {
    if (kind === 'intro') return introQuestion(t, pool);
    if (kind === 'year') return t.compilation ? null : yearQuestion(t);
    if (kind === 'artist') return artistQuestion(t, pool);
    if (kind === 'first') return firstQuestion(t, pool);
    if (kind === 'decade') return t.compilation ? null : decadeQuestion(t);
    if (kind === 'title') return titleQuestion(t, pool);
    if (kind === 'featured') return featuredQuestion(t, pool);
    if (kind === 'oddone') return oddOneQuestion(t, pool);
    if (kind === 'earlier') return earlierQuestion(t, pool);
    if (kind === 'lyric') return lyricQuestion(t, pool, lyricsOf.get(t));
    if (kind === 'finish') return finishQuestion(t, pool, lyricsOf.get(t));
    return null;
  };
  // take turns through the chosen types; when a type doesn't work for a song, try the next one
  let turn = 0;
  for (const t of pool) {
    if (out.length >= count) break;
    if (!t.uri) continue; // answer option only
    for (let k = 0; k < types.length; k++) {
      const q = make(types[(turn + k) % types.length], t);
      if (q) {
        out.push(q);
        turn = (turn + k + 1) % types.length;
        break;
      }
    }
  }
  return out;
}

// ---------- Pubquiz ----------
export async function triviaQuestions(settings, count) {
  const items = await bank.getQuestions({
    source: settings.source,
    categories: settings.categories,
    difficulty: settings.difficulty,
    lang: settings.lang === 'en' ? 'en' : 'nl',
    count,
  });
  return items.map((it) => {
    const correct = it.options[it.answer];
    const { options, answer } = withOptions(correct, it.options.filter((_, i) => i !== it.answer));
    return {
      kind: 'trivia',
      prompt: it.q,
      category: it.category,
      options,
      answer,
      track: null,
      audio: null,
      reveal: { title: correct, sub: it.category || '', art: null, note: it.note || '' },
    };
  });
}

// exposed for tests
export const POP_TYPES = ['year', 'artist', 'first', 'decade', 'title', 'featured', 'oddone', 'earlier', 'lyric', 'finish'];
export const _generators = { introQuestion, yearQuestion, artistQuestion, firstQuestion, decadeQuestion, titleQuestion, featuredQuestion, oddOneQuestion, earlierQuestion, lyricQuestion, finishQuestion, usableLines };
