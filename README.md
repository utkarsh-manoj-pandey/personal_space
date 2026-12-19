# Aether — Personal Workstation

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue?style=flat-square&logo=python&logoColor=white)](https://python.org)
[![PySide6](https://img.shields.io/badge/UI-PySide6%20%2B%20QtWebEngine-41cd52?style=flat-square&logo=qt&logoColor=white)](https://doc.qt.io/qtforpython-6/)
[![SQLite](https://img.shields.io/badge/Storage-18%20SQLite%20DBs%20(WAL)-0f80cc?style=flat-square&logo=sqlite&logoColor=white)](https://sqlite.org)
[![Tests](https://img.shields.io/badge/Tests-95%20passing-brightgreen?style=flat-square)](#testing)
[![No API keys](https://img.shields.io/badge/API%20keys-none%20required-8b5cf6?style=flat-square)](#live-data-sources-all-key-less)
[![No AI](https://img.shields.io/badge/AI-none-ef4444?style=flat-square)](#)

A desktop "everything app" for one person: a live world monitor, maps with turn-by-turn routing, weather, news with live TV, tasks, calendar, notes, contacts, documents, music, video, radio, images, calculators, clocks, a hardened private browser and a game suite — in one window.

- **Local first.** Your data lives in 18 SQLite databases under `data/`. Every module works offline from cache; an *Offline mode* switch blocks all network traffic.
- **Live where it matters, with zero API keys.** Real-time data comes from public, key-less sources (USGS, NASA, NOAA, Wikidata, World Bank, Open-Meteo, OpenStreetMap, radio-browser, YouTube…). No accounts, no tokens.
- **Deterministic.** No AI or LLM anywhere — parsers, engines and heuristics only.
- **No web server.** The UI is loaded from local files into QtWebEngine and talks to Python through `QWebChannel`.

---

## Modules

| | Module | What it does |
|---|---|---|
| ![](docs/screenshots/00_home_dashboard.png) | **Home** | Customizable live dashboard: greeting with current weather, agenda (events + public holidays), tasks with natural-language quick add, top headlines, markets, world pulse, system health, pinned notes, "On this day", launcher. |
| ![](docs/screenshots/01_world_monitor.png) | **World Monitor** | Situational-awareness map with toggleable layers: USGS earthquakes, GDACS disaster alerts, NASA EONET events (fires, storms, volcanoes), IODA internet outages (country choropleth), ISS position + ground track, submarine cables, maritime chokepoints, OpenSky air traffic, day/night terminator, news-volume "hotspots" watchlist (editable). Feeds for quakes, alerts, natural events, outages and CISA exploited-vulnerability (KEV) cyber alerts; NOAA space weather (Kp, solar wind, X-ray flares, R/S/G scales); multi-outlet news wire; live TV; markets ticker. Notifies on M6+ quakes. |
| ![](docs/screenshots/01b_world_globe.png) | **3D Globe** | Three.js globe with country borders, sun-lit hemisphere at the real sub-solar point, live event points with hover details and the ISS orbit. |
| ![](docs/screenshots/01c_country_intelligence.png) | **Country Intelligence** | 196 sovereign states with **current** heads of state/government, capital, currencies, languages, borders, inception (Wikidata, queried live); latest population/GDP/GDP per capita/growth/inflation/life expectancy (World Bank); a world choropleth for any metric; per-country dossier with Wikipedia summary, 16 World Bank time-series sparklines, live exchange rate, capital's local time and weather, headlines (English or local-language press), quakes/GDACS/outage status, upcoming public holidays and a jump to that country's live TV. |
| ![](docs/screenshots/02_maps_navigation.png) | **Maps & Navigation** | Autocomplete search (Photon), multi-stop drag-to-reorder routing for drive/cycle/walk (Valhalla, OSRM fallback) with alternatives and avoid tolls/highways/ferries, turn-by-turn list, elevation profile with ascent/descent, simulated navigation with spoken guidance, reachability isochrones (10/20/30 min), nearby places (Overpass), measure distance/area, saved places & routes, GPX/KML export, right-click actions, overlays (rail, cycling, hiking, sea marks, rain radar). **Dark Canvas** basemap renders fully offline from bundled Natural Earth vectors and blends in darkened street detail when online. |
| ![](docs/screenshots/03_weather.png) | **Weather** | Animated sky scene that reflects the actual conditions (sun position, clouds, rain, snow, lightning, fog, stars, moon phase), 15-minute nowcast sentence, interactive 48-hour charts (temperature, precipitation, wind, humidity, UV, pressure, clouds), 16-day range view with per-day drill-down, tiles for UV, wind compass/Beaufort, US AQI + pollutants, pollen, sun arc & golden hour, moon, pressure trend, storm potential (CAPE), "year ago" comparison, and an animated rain radar. Multiple saved locations. |
| ![](docs/screenshots/04_news_briefing.png) | **News** | Daily briefing that clusters the same story across outlets ("7 reports · 5 outlets"), topic sections and trending terms; 40+ curated sources with custom feeds and OPML import/export; worldwide search with time filters; 20 editions/languages; in-app reader that resolves Google News links and extracts article text; reading list. |
| ![](docs/screenshots/04b_news_live_tv.png) | **Live TV wall** | 57 verified live news channels across continents and languages (English, Hindi, Arabic, French, German, Spanish, Portuguese, Japanese, Korean, Chinese, Filipino), 1–9 tile layouts, one-click audio focus, fullscreen, filter by region/language, add your own channel or stream. Channels are resolved to their current live broadcast at runtime. |
| ![](docs/screenshots/04c_news_city_cams.png) | **City live cams** | 29 places (Times Square, Shibuya, Abbey Road, Venice, Mecca, Rio, Sydney, the ISS…). Streams are discovered on YouTube each time, so the wall keeps working when broadcasters change URLs. |
| ![](docs/screenshots/05_task_planner.png) | **Tasks & Planner** | Kanban with drag-and-drop, smart list (overdue/today/upcoming), Eisenhower matrix, day timeline with drag-to-block time, insights (throughput, priorities, projects, streaks). Quick add understands `Submit report fri 5pm !high #work +Q4 ~2 every week`. Subtasks, projects, tags, recurrence, focus sessions. |
| ![](docs/screenshots/06_calendar.png) | **Calendar** | Month/week/day/year/agenda views, drag to create, move and resize, recurring events, categories, public holidays for any country, task due dates overlay, reminders (in-app + desktop), conflict check, `.ics` import/export. |
| ![](docs/screenshots/07_notes.png) | **Notes** | Notebooks, tags, pin/archive, full-text search, Markdown editor with toolbar and shortcuts, edit/split/preview, clickable checklists, `[[wiki-links]]` with backlinks, outline, templates (daily journal, meeting, project…), autosave, focus mode, export to Markdown/HTML, turn a checklist into Planner tasks. |
| ![](docs/screenshots/08_contacts.png) | **Contacts** | A–Z directory, groups, favourites, profile with email/call/map/website actions, interaction timeline, birthdays (with yearly calendar events), duplicate finder, vCard import/export. |
| ![](docs/screenshots/09_document_viewer.png) | **Document Viewer** | Tabs; native PDF rendering with outline and text search; Word `.docx`; Markdown; syntax-highlighted code with line numbers, wrap and find; sortable/filterable CSV/TSV with column stats; collapsible JSON tree; sandboxed HTML; images, audio, video; per-file annotations; drag-and-drop. |
| ![](docs/screenshots/10_music.png) | **Music & Audio** | Folder library with ID3/FLAC/Ogg tags and embedded cover art, songs/albums/artists/genres/playlists/favourites/recent/most-played, queue, shuffle/repeat, 10-band EQ with presets, visualizers, synced `.lrc` lyrics, sleep timer, speed. **Ambient mixer** generates soundscapes live (noise colours, rain, ocean, wind, fireplace, binaural beats, drone). |
| ![](docs/screenshots/11_video_player.png) | **Video Player** | Library and playlist, resume, seek-bar thumbnails, frame stepping, A–B loop, 0.25–4× speed, audio boost to 300 %, subtitles (auto-detected sidecars, SRT→VTT, size and delay), picture adjustments, fit/rotate, PiP, screenshots, bookmarks exported as chapters. |
| ![](docs/screenshots/12_internet_radio.png) | **Internet Radio** | 50,000+ stations (radio-browser): top, trending, countries, genres, languages, map, search; shows the **song currently playing** (ICY metadata read natively), favourites, history, custom streams, M3U/PLS import/export, recording to file, EQ, visualizer, sleep timer. |
| ![](docs/screenshots/13_image_catalog.png) | **Image Catalog** | Folder library with cached thumbnails, favourites, tags, lightbox with zoom/pan/rotate/slideshow/filmstrip, EXIF and GPS (opens in Maps), histogram and colour palette, non-destructive editor (crop, rotate/flip, 10 adjustments, presets, resize, export JPEG/PNG/WebP). |
| ![](docs/screenshots/14_calculator.png) | **Calculator** | Own safe expression engine (no `eval`): implicit multiplication, factorial, percent, variables, 40+ functions. Scientific, Programmer (8–64-bit, bit toggles, IEEE-754), Graphing (pan/zoom/trace/roots), 14 unit categories, live currency with up to 5-year history, date maths, finance (EMI amortization, SIP, CAGR, tip/discount/tax), statistics with regression. |
| ![](docs/screenshots/15_clocks.png) | **Clocks & Timers** | World clocks with a day/night map, time-zone converter and meeting planner, alarms with repeat days and snooze, multiple persistent timers, stopwatch with lap analysis, Pomodoro focus linked to tasks with weekly stats. Alarms and timers ring from any module. |
| ![](docs/screenshots/16_privacy_browser.png) | **Privacy Browser** | A real browser, not an iframe: native Chromium tabs in an **off-the-record** profile overlaid on the UI. Blocks 175 major tracker/ad/fingerprinting domains plus your own list (live shield log), HTTPS-Only upgrades, Global Privacy Control + DNT, third-party cookie blocking, fingerprint shield, WebRTC IP-leak protection, JS/images/WebGL/pop-up toggles, UA profiles, private search engines, reader view, find, zoom, PDF/screenshot, downloads, session-only history, one-click "burn". |
| ![](docs/screenshots/17_game_suite.png) | **Game Suite** | 15 games: Chess (full rules incl. castling, en passant, promotion; perft-verified move generator; engine in a Web Worker; undo, hints, PGN), Checkers, Reversi, Four in a Row, Gomoku, Tic-Tac-Toe, Sudoku, Mines, Merge Tiles, Memory Match, Sliding Puzzle, Klondike Solitaire, Snake, Brick Breaker, Typing Speed. Four AI levels, stats and best scores. |
| ![](docs/screenshots/18_settings.png) | **Settings** | Every preference in one place: themes (dark/midnight/light), accent, density, font size, zoom, motion; location and units; sidebar order/visibility and startup module; dashboard widgets; per-module options (World Monitor layers, map style, editions, EQ, Pomodoro, browser protections…); notifications; offline mode and cache; database diagnostics, backup, optimize and integrity check; workspace export/import. |

Global: **Ctrl + K** command palette (modules, actions, inline calculator, and search across notes, tasks, contacts and events), notification centre, topbar mini-player for music/radio, collapsible sidebar (**Ctrl + B**), **Alt + 1…9** module switching.

---

## Architecture

```
app.py                         Qt window, persistent web profile, request interceptor, tray, permissions
backend/
  bridge.py                    QWebChannel slots (≈190) — the only gateway between UI and Python
  privacy_browser.py           Native off-the-record browser: tabs, interceptor, cookie filter, scripts
  database_manager.py          18 isolated SQLite DBs (WAL) + additive column migrations
  modules/                     One service per domain (planner, calendar, notes, contacts, …)
    workspace_service.py       Settings (kv) + schemaless collections in workspace.db
    files_service.py           Folder scans, audio tags & covers, sidecars, DOCX/PDF loading, thumbnails
  core/                        Pure-Python algorithms (graphs, stats, search, NLP, compression, crypto…)
frontend/
  index.html                   Shell
  css/app.css                  Design system (themes, components)
  js/core/                     Runtime: bridge/net/cache/store, UI kit & charts, markdown, media engine, maps, feeds
  js/modules/                  One file per module (home, world, maps, weather, news, …, games, settings)
  data/                        Bundled Natural Earth country polygons + populated places (offline maps)
  vendor/                      Leaflet, Three.js, QWebChannel, Inter & JetBrains Mono fonts
  newtab.html                  Private browser's start page
```

Notes on a few design decisions:

- **Network requests run in the UI**, asynchronously, so Python slots never block the Qt thread. Responses are cached in IndexedDB (stale-while-error), which is what makes modules useful offline.
- **APIs that reject browser requests** (e.g. the World Bank sits behind a Cloudflare rule that rejects any `Origin` header) go through `nativeFetch`, a threaded Python HTTP client that answers through a Qt signal. The UI falls back to it automatically when a browser fetch fails.
- **The UI is served from `file://`**, so Chromium sends no `Referer`. YouTube embeds then fail with *Error 153* and some tile/geocoding servers refuse requests; `AppRequestInterceptor` in `app.py` adds a stable app referer to requests the UI itself initiates.
- **The privacy browser is native** because real websites refuse to be framed. Each tab is a `QWebEngineView` in an off-the-record `QWebEngineProfile`, positioned exactly over the HTML viewport and hidden whenever a dialog opens.

### Live data sources (all key-less)

| Source | Used for |
|---|---|
| USGS · GDACS · NASA EONET | Earthquakes · disaster alerts · natural events |
| NOAA SWPC · IODA (Georgia Tech) · CISA KEV | Space weather · internet outages · exploited vulnerabilities |
| Wikidata · Wikipedia · World Bank | Country facts and leaders · summaries & "On this day" · economic indicators |
| Open-Meteo · RainViewer | Forecast, air quality, pollen, elevation, geocoding, history · radar |
| OpenStreetMap · CARTO · Esri · OpenTopoMap · OpenRailwayMap · Waymarked Trails · OpenSeaMap | Map tiles and overlays |
| Photon · Nominatim · Valhalla & OSRM (FOSSGIS) · Overpass | Geocoding · routing & isochrones · nearby places |
| Google News RSS + publisher feeds · YouTube | News · live TV and city cams |
| radio-browser.info | Radio directory |
| Yahoo Finance · CoinGecko · open.er-api · Frankfurter (ECB) | Markets · crypto · exchange rates & history |
| Nager.Date · TeleGeography · OpenSky · wheretheiss.at | Public holidays · submarine cables · air traffic · ISS |

---

## Getting started

Requirements: Python 3.10+, a desktop session (X11/Wayland/macOS/Windows).

```bash
git clone https://github.com/utkarsh-manoj-pandey/personal_space.git
cd personal_space
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python3 app.py
```

Useful keys: **F11** fullscreen · **Ctrl + = / − / 0** zoom · **Ctrl + Shift + R** reload the UI · **?** shortcut list.

Runtime state that is not committed: `data/web_profile/` (web caches) and `data/thumbnails/`.

## Testing

```bash
python3 -m pytest -q          # 95 tests: services, engines, bridge slots, migrations, file parsers, browser filtering
```

`scripts/capture_screenshots.py` launches the real app and regenerates every image in `docs/screenshots/` (needs a display and network).

### Command-line tools

```bash
python3 scripts/database_tool.py audit|integrity|optimize|backup [--target DIR]
python3 scripts/database_tool.py query --db notepad.db --sql "SELECT title FROM notes"
python3 scripts/benchmark_suite.py [--quick]
```

---

## Privacy

- No telemetry, analytics or accounts. Settings and data stay in `data/`.
- Outbound requests go only to the public sources listed above, only when a module needs them, and never carry personal data. **Offline mode** stops them entirely.
- The private browser keeps nothing on disk; history is in memory for the session and "burn" destroys the profile.
- SQL is parameterized throughout; the calculator uses its own parser rather than `eval`.

## Known limitations

- **Video codecs:** the open-source QtWebEngine build has no H.264/H.265/AAC. WebM (VP8/VP9/AV1), Ogg and most audio formats play; for other files the player offers "Open with system player".
- **Live channels** depend on what broadcasters are streaming; off-air channels are shown as such and can play their latest video.
- **Public services can be slow or flaky** (the World Bank API in particular). Requests retry, fall back (e.g. Wikidata values) and serve cached data, but a first-ever load can show gaps.
- **Location** is approximate (IP-based) unless you set it in *Settings → General & location*.
