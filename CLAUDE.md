# Wexer 2.0 — working notes

- Every push to `main` deploys to the balena fleet `g_jeroen_dat/wexer2` (the bar PC).
- The bar PC is off by default (only on when someone presses the power button), so "offline"
  in balena is normal; an update installs when it is switched on — then restart all containers.
- **After every update, restart all containers on the bar.** The deploy workflow
  does this itself (step "Restart all containers after the update") once the device
  runs the new release. If the device was off or the step timed out, restart them by
  hand: `balena device restart <uuid>` (all services, not just the changed one).
- Only push when Jeroen says so: a push updates the bar right away.
- Settings, stock, `/admin` and `/diag?pin=...` are behind the code (default 252525,
  changeable in the settings).

## Easter eggs
Jeroen wants surprises: tell him HOW MANY there are, never WHERE.
Policy (from Jeroen): keep it at 10 for now, don't add new ones. When he reports one found,
remove that one in the next build; add a new one later when a good opportunity comes up.
Current total: 10 (all in `app/public/js/eggs.js` + `fx.js`):
1. Tap the "BAR 01" tag 7× within 3 s → "BAR 13" + a ghost floats by
2. Hold the "Wexer 2.0" logo 2 s → lights out, glowing eyes
3. Enter 1031 on any code pad → pumpkin rain (screen and /admin)
4. Spooky song playing (Thriller, Ghostbusters, …) → bats circle the album art
5. Halloween looks: a spider lowers itself every 12–25 min
6. 00:00–00:59 Amsterdam time → "spookuur" instead of the date, glitching clock
7. Enter 2704 on any code pad → orange rain (hearts, crowns, flags)
8. A song by Hazes playing → orange glow and 🍻 rising next to the album art
9. Friday 17:00–17:05 Amsterdam time → a "vrijdagmiddagborrel" banner slides across
10. Konami code (↑↑↓↓←→←→ B A) on a controller or keyboard → scanlines + "+30 LEVENS"

## Language
- The pages are written in Dutch; `app/public/js/i18n.js` translates every text to
  English when the language setting is English. Add new Dutch UI texts to its dictionary.
- Questions come from the server in the chosen language (`data-seed/hollands.json` and
  `starter-questions.json` are bilingual; Open Trivia DB is English with Dutch translations).

## Games
- `games/` container (127.0.0.1:8081, volume games-data) keeps the uploaded game files and
  serves the EmulatorJS player page; EmulatorJS loads from cdn.emulatorjs.org (pinned 4.2.3).
- The app proxies `/games/*` (GET) for the screen and `/api/admin/games` (PUT/DELETE, code).
- Browser runs with ENABLE_GPU=1 for N64 speed and UDEV=1 for (hot-plugged) controllers.
- Controllers 2–4 (games/server.js player page): EmulatorJS 4.2.3 maps controller buttons for player 1 only, so the
  page copies player 1's buttons to players 2–4 at game start (also over saved per-game settings), and hands
  EmulatorJS a gap-free gamepad list (Chrome keeps a pad's number after unplugging; EJS looks pads up by position).
  Only the user's own game files; no downloads.
- Sound: everything plays through the USB card. spotify/start.sh writes an ALSA dmix config to
  the shared `audio-config` volume; the browser image (browser/) links it as /etc/asound.conf.
  Both containers run with `ipc: host` so the mixer is shared. Game volume default 25%, music 75%.

## Home screen
- Tiles: Spelletjes (hub: pub/pop/intro quiz, Clocktower (botc container), retro games, drankrad (liquor in stock: no wine/beer/bubbles/port/sherry/vermouth/bitters), draai het rad), Cocktails,
  Karaoke (LRCLIB synced lyrics), Fotomuur (photos from phones), Meedoen.
- Music search (🔍 in the music controls, `public/js/music.js`): songs → speaker queue (play before
  the rest of the playlist); playlists (search + the linked account's own) → play now via go-librespot.
  Spotify's own editorial playlists can't be read by the Web API (no preview) but do play.
- Phones: tabs Spel, Verzoekjes (song requests: off / approve on screen / straight to queue),
  Foto's, Cocktails.

## Public address and guests
- The join page can be public (balena public device URL, PUBLIC_URL device variable for the
  QR code). Screen control (socket `screen:hello`), `/games/*` and the photo list only work
  from 127.0.0.1 (the kiosk); admin is behind the code; wrong room codes are rate-limited.
- Guest check-ins (`lib/guests.js`): days per name, shown only on /admin tab Gasten.
- Room code and players are saved (`data/room.json`), so phones stay joined after a restart;
  only "new room code" changes it. One name = one player (case/spaces ignored).
- Phone Spel tab = game picker: separate waiting rooms 🧠 Pubquiz, 🎤 Popquiz, 🎧 Intro raden (opt-in: `quiz:join
  {type}`, player field `quiz` = room in room.json; only that room plays when that quiz type starts; counts via
  `quizRooms`), 🩸 Clocktower (website or the bar's own copy, see Blood on the Clocktower) and 🎲 Qwixx (opens boardpass.maisonbaron.nl).
- Quiz setup: shows only phones in that quiz's room; the screen can add a name by hand (no phone, joins that
  room) or take someone out (× on the chip, `quiz:out`; the phone goes back to the picker).
- Credits (`lib/credits.js`): /admin tab Tegoed — free name, add any amount, −1 per tap.
- /admin tab Voorraad: the stock from the phone (bottles, ook in huis, own bottles), `/api/admin/stock*`.
- Own bottles have a type (`kind`: Sterke drank, Likeur, Wijn & bubbels, Bier, Vermout & bitters, Fris,
  Sap, Siroop, Overig); the drankrad takes own bottles of type Sterke drank and Likeur.
- Hub card Qwixx: overlay with a QR code to https://boardpass.maisonbaron.nl (`/qr/qwixx.png`; the
  site can't be framed, so phones play it).
- Scrollbars use the look's colours (app.css, end).
- Halloween looks (SPOOKY_THEMES): the screensaver gets 7 drifting ghosts (`#saver-ghosts`, saver.js).
- Party extras are tied to the look (PARTY_OF_THEME in tiles.js), not to dates. Themed quiz sets
  (`look` in bank.js SETS) and cocktail tags (`look` in cocktails.js tags) only show in that look.
- Halloween extras: Griezelquiz (data-seed/griezel.json, 42 bilingual questions), cocktail tag
  "Griezelig" (spooky names), spooky sounds every 6–15 min (public/js/spooky.js, Web Audio, not during
  a quiz question/game/karaoke); switch: settings "Griezelgeluiden" + /admin Scherm (`spookySounds`).
- Nederland looks: only the 🧡 Oranjequiz (data-seed/oranje.json). Jeroen wants no other Dutch extras.
- Oktoberfest looks: 🍺 Bierquiz (data-seed/bier.json); Prost-moment every 30–50 min (public/js/prost.js:
  "OANS! ZWOA! DREI! G'SUFFA!" with synthesized brass + clinking glasses — no recording of the song;
  switch "Prost-momenten" in settings + /admin, `prostMoments`; "▶ Nu proosten" button);
  Maßkrugstemmen (hub card, stopwatch + top 10 in lib/masskrug.js / public/js/masskrug.js; clearing the
  list needs the code; `.party-only` + :root[data-party]); screensaver pretzels + rising foam.
  (The Bierrad was removed again on Jeroen's request.)
- Oud & Nieuw looks (group "Oud & Nieuw", party `newyear`): 🥂 Champagne (black/gold), 🎆 Vuurwerk (night sky),
  🍩 Oliebollenkraam (cream, red-white stripe). 🎆 Oudejaarsquiz (data-seed/oudnieuw.json, 32 questions);
  screensaver fireworks bursts + champagne bubbles.
  Extras (public/js/newyear.js, lib/newyear.js): countdown from 23:50 Amsterdam every night in these looks
  (last 10 s full screen, 00:00 "Gelukkig nieuwjaar <year>" + fireworks + resolutions roll); good resolutions
  from phones (Spel tab, max 5 per name, ticker at the bottom of the screen, remove in /admin Gasten);
  Oliebollenteller (hub card, +1/−1 per name, phones see top 5; reset needs the code); "🥂 Bubbels"
  cocktail filter; Vuurwerk! hub card (canvas show + synthesized bangs). Test buttons in the settings.
- Tiki group: 🌺 Tiki Bar look (party `tiki`): dark wood, bamboo frames, swaying palm leaves, flickering
  torches. The older "Tiki" look in Zomer is unchanged. Extras: 🌴 Tikiquiz (data-seed/tiki.json, 29 questions);
  "🍹 Tiki" cocktail filter (tiki names, orgeat/falernum, rum + pineapple/coconut/passion); Vulkaanmoment every
  30–50 min (public/js/volcano.js, switch "Vulkaanmomenten" `volcanoMoments`, "▶ Nu uitbarsten"); Limbo (hub
  card, public/js/limbo.js: bar drops 5/10 cm per round, tap names out, winner's height in a top 10, lowest
  wins); Hula-hoop (hub card, same stopwatch as Maßkrugstemmen, kind `hula`); screensaver moon, waves, fish.
  Top lists for masskrug/hula/limbo live in lib/masskrug.js (`kind`).
- Screensaver shows the photos in random order (shuffle bag in saver.js, no repeats in a row).
- Look "Modderpret" (group Kinderfeest): pink, sky, green hills with mud puddles, clouds. Original design —
  no Peppa Pig (protected character; asked for, made this instead).
  Own animal crew (public/img/critters): buttons owl=previous, crocodile=play, penguin=next,
  honey badger=search; tiles mole rat (Spelletjes), manatee (Cocktails), cat & dog (Karaoke),
  honey badger (Fotomuur), crocodile (Meedoen).
- Phones can save photos from the wall (Foto's tab → pick → Opslaan): share sheet with the
  files when the phone supports it, else a zip from `/api/photos.zip` (joined players only).
- Phones don't load the 10 MB emoji font (kiosk only); responses are gzipped.

## Built, waiting for the next push
- Settings on the screen close (and lock) when you tap next to the panel.
- Wi-Fi only (Jeroen): the join QR uses the PC's LAN address (PUBLIC_URL is ignored now).
  When pushing: also switch OFF the balena public device URL (and remove the PUBLIC_URL
  device variable), so there's no internet access anymore.
- Wi-Fi QR on the Meedoen tile (step 1 Wi-Fi, step 2 Meedoen), set in /admin → Scherm → "Wifi van
  de bar"; the password lives only in settings and the screen state, never sent to phones.

## Blood on the Clocktower
**Jeroen: BotC changes are made in the jdatje/botc repo (also botc.maisonbaron.nl, Gregor) and merged to `main`
there. The Wexer runs that repo; nothing BotC-specific lives in app/ any more.**
- Service `botc` (docker-compose, folder `botc/`): clones jdatje/botc at build; `start.sh` fetches the newest
  `main` at every container start (falls back to the copy it has without internet). So a merge in the repo
  reaches the bar at its next boot or container restart, without a Wexer push. Port 8090, volume botc-data.
- The bar plays in a fixed "house room" WEXER (HOUSE_CODE, HOST_SECRET=wexer-house-room in compose; the app's
  BOTC_HOST_SECRET default matches). The app calls POST http://127.0.0.1:8090/host/house every 10 s with the admin
  code as storyteller code (also right after the code changes) and gets phase/players back (`botc:status`).
- Setting `botcSource` (/admin → Scherm → Blood on the Clocktower): `web` (default, since 30 Oct 2026) or `local`.
  web: the screen frames https://botc.maisonbaron.nl/?embed=1 (Boardpass allows framing from localhost and
  *.maisonbaron.nl; the kiosk signs in once, which needs a USB keyboard) — a letter pad for the game code, then the
  table view; phones' tile opens the website (Boardpass account + game code). local: the bar's own copy below.
- local: hub card "Clocktower" opens `<LAN-IP>:8090/?code=WEXER&watch=1&embed=1` in a full-screen frame (table
  view, join QR, day timer); 🔑 Storyteller + admin code = grimoire on the screen, ⏏ back to the table view,
  ✕ Close (postMessage). Opens by itself when a game starts.
- local, phones: Spel tab tile "Clocktower" links to `<LAN-IP>:8090/?code=WEXER&name=<Wexer name>`: in the game at once.
  Storyteller on a phone: 🔑 "I'm the storyteller" + admin code.

## For the next update (from Jeroen, not built yet)
- More questions for the Popquiz and Intro raden (Jeroen, 31 Oct 2026). These quizzes are built from songs:
  the hits list `data-seed/hits.json` (239 songs, `nl` flag for Hollandse hits) + Spotify playlists. Plan:
  enlarge hits.json a lot (more decades/genres, more Dutch hits), maybe new music sets per decade or themed
  per look (like the themed pubquiz sets), and new question types (Jeroen: "more question types will be great",
  also wants more sets). Proposed to him (31 Oct): popquiz types: lyric line → which song (LRCLIB), finish the lyric,
  which decade, who sings along (featured artist), odd one out (3 songs by one artist + 1 not), higher/lower year
  vs the previous song, name the title (after the clip); intro variants: chorus round (start in the middle),
  speed round (3 s clips). Sets: per decade (70s–20s), Nederlandstalig, party/après-ski/carnaval, one-hit wonders,
  film & TV, Eurovision, themed per look (Halloween, Oktoberfest, Oud & Nieuw, Tiki/zomer, Kinderfeest).
  Jeroen chose ALL of these question types, intro variants and sets (31 Oct 2026); build only when he says.
- Drankrad (bottle wheel): after tapping to spin, the wheel runs off the screen — it must stay fully on screen
  (size it to the available height; check with many bottles and long names).
- Connection icon on the screen (top bar, next to the clock) showing the bar PC's network status: connected
  (cable/LAN or Wi-Fi — show which), no internet, or no network (Wi-Fi seemed to drop on 31 Oct 2026; since then
  the bar PC is also on a LAN cable, so both can be present). Ideas: the app checks the supervisor API / NetworkManager
  (which interface is up: ethernet vs wifi) + a quick internet check every ~15 s; the kiosk also notices a lost socket.
- Phones: someone who already joined with their name gets a way into the admin panel from
  the phone page (e.g. a "Beheer" link/button that opens /admin; still behind the code).
