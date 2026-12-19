/* Music & Audio — local library (tags, covers), albums/artists/playlists, queue, EQ, visualizer, lyrics, ambient soundscape mixer. */
(function () {
  'use strict';
  const S = { tracks: [], playlists: [], view: 'songs', sel: null, q: '', sort: { k: 'artist', d: 1 }, queue: [], qi: -1, shuffle: false, repeat: 'off', covers: new Map(), lyrics: null };
  const APP_DATA = decodeURI(location.pathname).replace(/\/frontend\/index\.html$/, '/data');
  let root, stopViz;

  // ------------------------------------------------------------------ library
  async function loadLib() { S.tracks = await Coll.list('music.tracks'); S.playlists = await Coll.list('music.playlists'); }
  async function scan(folders = Store.get('media.musicFolders'), quiet = false) {
    const all = [APP_DATA + '/audio', ...folders]; const known = new Set(S.tracks.map((t) => t.path)); let added = 0;
    const prog = quiet ? null : UI.toast('Scanning music folders…', 'info', { timeout: 0 });
    for (const f of all) {
      const files = await api('listMediaFiles', f, 'audio', true).catch(() => []);
      const fresh = files.filter((x) => !known.has(x.path));
      for (let i = 0; i < fresh.length; i += 8) {
        const batch = await Promise.all(fresh.slice(i, i + 8).map(async (x) => { const m = await api('readAudioMeta', x.path, false).catch(() => ({})); return { id: 't' + hash(x.path), path: x.path, title: m.title || x.name.replace(/\.[^.]+$/, ''), artist: m.artist || 'Unknown artist', album: m.album || x.folder || 'Unknown album', genre: m.genre || '', year: (m.year || '').slice(0, 4), track: +m.track || 0, duration: m.duration || 0, size: x.size, added: Date.now(), plays: 0, fav: false, cover_path: m.cover_path || '' }; }));
        await Coll.putMany('music.tracks', batch); S.tracks.push(...batch); added += batch.length;
      }
    }
    prog && prog(); if (!quiet || added) UI.toast(added ? `Added ${added} tracks to your library` : 'Library is up to date', 'ok');
    render(); fillDurations();
  }
  async function fillDurations() {
    const todo = S.tracks.filter((t) => !t.duration).slice(0, 400); const a = new Audio(); a.preload = 'metadata';
    for (const t of todo) { const d = await new Promise((res) => { const done = () => { a.onloadedmetadata = a.onerror = null; res(isFinite(a.duration) ? a.duration : 0); }; a.onloadedmetadata = done; a.onerror = done; a.src = fileUrl(t.path); setTimeout(done, 3000); }); if (d) { t.duration = d; Coll.put('music.tracks', t); } }
    if (todo.length && S.view === 'songs') renderMain();
  }
  async function cover(t) {
    if (!t) return ''; const key = t.album + '|' + t.artist; if (S.covers.has(key)) return S.covers.get(key);
    let url = ''; if (t.cover_path) url = fileUrl(t.cover_path); else { const c = await Cache.get('cover:' + key); if (c) url = c.v; else { const m = await api('readAudioMeta', t.path, true).catch(() => ({})); url = m.cover || (m.cover_path ? fileUrl(m.cover_path) : ''); if (url && url.length < 1.5e6) Cache.set('cover:' + key, url); } }
    S.covers.set(key, url); return url;
  }
  const art = (url, size = 44, r = 8) => `<div class="cov" style="width:${size}px;height:${size}px;border-radius:${r}px;${url ? `background-image:url('${url}')` : ''}">${url ? '' : icon('music', '', size * 0.4)}</div>`;

  // ------------------------------------------------------------------ playback
  const byId = (id) => S.tracks.find((t) => t.id === id);
  function playList(ids, start = 0) { S.queue = ids.slice(); if (S.shuffle) { const first = S.queue.splice(start, 1)[0]; S.queue.sort(() => Math.random() - 0.5); S.queue.unshift(first); start = 0; } S.qi = start; playCurrent(); }
  async function playCurrent() {
    const t = byId(S.queue[S.qi]); if (!t) return; const c = await cover(t);
    Media.play({ kind: 'music', id: t.id, src: fileUrl(t.path), title: t.title, artist: t.artist, album: t.album, art: c });
    t.plays = (t.plays || 0) + 1; t.lastPlayed = Date.now(); Coll.put('music.tracks', t);
    if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: c ? [{ src: c }] : [] }); }
    loadLyrics(t); renderNow(); renderMain(true);
  }
  function next(auto = false) { if (!S.queue.length) return; if (auto && S.repeat === 'one') return playCurrent(); if (S.qi < S.queue.length - 1) S.qi++; else if (S.repeat === 'all' || !auto) S.qi = 0; else return; playCurrent(); }
  function prev() { if (Media.audio.currentTime > 4) return Media.seek(0); S.qi = Math.max(0, S.qi - 1); playCurrent(); }
  async function loadLyrics(t) {
    S.lyrics = null; const sc = await api('findSidecars', t.path).catch(() => ({})); let txt = sc.lyrics;
    if (!txt) { const m = await api('readAudioMeta', t.path, false).catch(() => ({})); txt = m.lyrics; }
    if (txt) { const lines = [...txt.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/g)].map((m) => ({ t: +m[1] * 60 + +m[2], s: m[3].trim() })); S.lyrics = lines.length ? { synced: true, lines } : { synced: false, text: txt }; }
    renderLyrics();
  }
  function renderLyrics() {
    const el = $('#mu-lyr', root); if (!el) return;
    if (!S.lyrics) { el.innerHTML = '<div class="faint" style="text-align:center;padding:20px">No lyrics found. Place a matching <span class="mono">.lrc</span> file next to the track.</div>'; return; }
    el.innerHTML = S.lyrics.synced ? S.lyrics.lines.map((l, i) => `<p data-li="${i}" data-t="${l.t}">${esc(l.s) || '♪'}</p>`).join('') : `<pre style="white-space:pre-wrap;font:inherit">${esc(S.lyrics.text)}</pre>`;
  }
  Bus.on('media:time', ({ t, d, item }) => {
    if (!item || item.kind !== 'music' || !root) return;
    const sb = $('#mu-seek', root); if (sb && !sb.dragging) { sb.max = d || 0; sb.value = t; } const tt = $('#mu-time', root); if (tt) tt.textContent = `${fmt.dur(t)} / ${fmt.dur(d)}`;
    if (S.lyrics?.synced) { const ls = S.lyrics.lines; let i = ls.findIndex((l) => l.t > t) - 1; if (i < -1) i = ls.length - 1; $$('#mu-lyr p', root).forEach((p) => p.classList.toggle('on', +p.dataset.li === i)); const on = $('#mu-lyr p.on', root); if (on) on.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  });
  Bus.on('media:ended', (it) => { if (it && it.kind === 'music') next(true); });
  Bus.on('media:next', (it) => { if (it && it.kind === 'music') next(); });
  Bus.on('media:prev', (it) => { if (it && it.kind === 'music') prev(); });
  Bus.on('media:state', () => { if (root) renderBar(); });

  // ------------------------------------------------------------------ views
  const NAV = [['now', 'Now playing', 'disc'], ['songs', 'Songs', 'music'], ['albums', 'Albums', 'grid'], ['artists', 'Artists', 'user'], ['genres', 'Genres', 'tag'], ['favs', 'Favourites', 'heart'], ['recent', 'Recently played', 'history'], ['top', 'Most played', 'trending-up'], ['queue', 'Queue', 'list'], ['ambient', 'Ambient mixer', 'waves']];
  function renderSide() {
    $('#mu-nav', root).innerHTML = NAV.map(([k, l, ic]) => `<div class="li ${S.view === k ? 'on' : ''}" data-nav="${k}" style="padding:7px 14px;border:0">${icon(ic)}<span class="grow">${l}</span>${k === 'queue' && S.queue.length ? `<span class="faint mono" style="font-size:11px">${S.queue.length}</span>` : ''}</div>`).join('')
      + `<div class="row between" style="padding:14px 14px 4px"><span class="eyebrow">Playlists</span><button class="btn icon sm ghost" id="pl-add">${icon('plus')}</button></div>` + S.playlists.map((p) => `<div class="li ${S.view === 'pl' && S.sel === p.id ? 'on' : ''}" data-pl="${p.id}" style="padding:7px 14px;border:0">${icon('list')}<span class="grow truncate">${esc(p.name)}</span><span class="faint mono" style="font-size:11px">${(p.tracks || []).length}</span></div>`).join('');
  }
  function songsFor() {
    const q = S.q.toLowerCase(); let list = S.tracks;
    if (S.view === 'favs') list = list.filter((t) => t.fav); if (S.view === 'recent') list = list.filter((t) => t.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 100);
    if (S.view === 'top') list = list.filter((t) => t.plays).sort((a, b) => b.plays - a.plays).slice(0, 100);
    if (S.view === 'album') list = list.filter((t) => t.album === S.sel).sort((a, b) => a.track - b.track || a.title.localeCompare(b.title));
    if (S.view === 'artist') list = list.filter((t) => t.artist === S.sel); if (S.view === 'genre') list = list.filter((t) => (t.genre || 'Unknown') === S.sel);
    if (S.view === 'pl') { const p = S.playlists.find((x) => x.id === S.sel); list = (p?.tracks || []).map(byId).filter(Boolean); }
    if (S.view === 'queue') list = S.queue.map(byId).filter(Boolean);
    if (q) list = list.filter((t) => (t.title + ' ' + t.artist + ' ' + t.album + ' ' + t.genre).toLowerCase().includes(q));
    if (S.view === 'songs') { const { k, d } = S.sort; list = list.slice().sort((a, b) => (k === 'duration' || k === 'plays' ? (a[k] || 0) - (b[k] || 0) : String(a[k] || '').localeCompare(String(b[k] || ''))) * d || a.album.localeCompare(b.album) || a.track - b.track); }
    return list;
  }
  function table(list, title, sub = '', headArt = '') {
    const cur = Media.current?.kind === 'music' ? Media.current.id : null; const tot = list.reduce((a, t) => a + (t.duration || 0), 0);
    return `<div class="page" style="padding-top:18px"><div class="row" style="gap:18px;margin-bottom:16px">${headArt}<div class="grow"><div class="eyebrow">${esc(sub)}</div><div class="h1">${esc(title)}</div><div class="muted">${fmt.plural(list.length, 'track')} · ${fmt.dur(tot)}</div></div><button class="btn primary" data-act="playall">${icon('play')}Play</button><button class="btn" data-act="shuffleall">${icon('shuffle')}Shuffle</button></div>
      ${list.length ? `<table class="table mu-t"><thead><tr><th style="width:36px">#</th>${[['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['plays', 'Plays'], ['duration', '⏱']].map(([k, l]) => `<th class="sortable" data-sort="${k}">${l}${S.view === 'songs' && S.sort.k === k ? (S.sort.d > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}<th style="width:84px"></th></tr></thead><tbody>${list.map((t, i) => `<tr class="${t.id === cur ? 'on' : ''}" data-tid="${t.id}" data-i="${i}"><td class="faint mono">${t.id === cur && Media.state().playing ? icon('volume', 'accent', 14) : i + 1}</td><td><b style="font-weight:550">${esc(t.title)}</b></td><td class="text2">${esc(t.artist)}</td><td class="text2 truncate" style="max-width:220px">${esc(t.album)}</td><td class="faint mono">${t.plays || ''}</td><td class="faint mono">${t.duration ? fmt.dur(t.duration) : ''}</td><td style="white-space:nowrap"><button class="btn icon sm ghost" data-fav="${t.id}" style="color:${t.fav ? 'var(--pink)' : 'var(--faint)'}">${icon('heart')}</button><button class="btn icon sm ghost" data-more="${t.id}">${icon('more-h')}</button></td></tr>`).join('')}</tbody></table>`
        : UI.empty('music', S.tracks.length ? 'No tracks here' : 'Your library is empty', S.tracks.length ? '' : 'Add a music folder — tags, album art and lyrics are read locally.', `<button class="btn primary" data-act="addfolder">${icon('folder-open')}Add music folder</button>`)}</div>`;
  }
  async function renderMain(soft) {
    const el = $('#mu-main', root); const v = S.view;
    if (soft && !['songs', 'favs', 'recent', 'top', 'album', 'artist', 'genre', 'pl', 'queue'].includes(v)) return;
    if (v === 'now') { el.innerHTML = nowHtml(); renderNow(); renderLyrics(); attachViz(); return; }
    if (v === 'ambient') { Ambient.render(el); return; }
    if (v === 'albums' || v === 'artists' || v === 'genres') {
      const key = { albums: 'album', artists: 'artist', genres: 'genre' }[v]; const groups = {}; S.tracks.forEach((t) => { const k = t[key] || 'Unknown'; (groups[k] = groups[k] || []).push(t); });
      const items = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0])).filter(([k]) => !S.q || k.toLowerCase().includes(S.q.toLowerCase()));
      el.innerHTML = `<div class="page" style="padding-top:18px"><div class="h1" style="margin-bottom:14px">${{ albums: 'Albums', artists: 'Artists', genres: 'Genres' }[v]}</div><div class="grid auto-fill" style="--min:${v === 'genres' ? 180 : 170}px">${items.map(([k, ts]) => `<div class="mu-card" data-open="${attr(k)}"><div class="mu-art" data-coverfor="${attr(ts[0].id)}" style="${v === 'artists' ? 'border-radius:50%' : ''}">${icon(v === 'genres' ? 'tag' : v === 'artists' ? 'user' : 'disc', '', 36)}</div><b class="truncate">${esc(k)}</b><span class="faint truncate" style="font-size:12px">${v === 'albums' ? esc(ts[0].artist) + ' · ' : ''}${fmt.plural(ts.length, 'track')}</span></div>`).join('') || UI.empty('disc', 'Nothing here yet')}</div></div>`;
      if (v !== 'genres') el.querySelectorAll('[data-coverfor]').forEach(async (d) => { const u = await cover(byId(d.dataset.coverfor)); if (u) { d.style.backgroundImage = `url('${u}')`; d.innerHTML = ''; } });
      return;
    }
    const list = songsFor(); let title = { songs: 'All songs', favs: 'Favourites', recent: 'Recently played', top: 'Most played', queue: 'Play queue' }[v] || S.sel; let sub = { album: 'Album', artist: 'Artist', genre: 'Genre', pl: 'Playlist' }[v] || 'Library';
    if (v === 'pl') title = S.playlists.find((p) => p.id === S.sel)?.name || 'Playlist';
    let headArt = ''; if (v === 'album' && list[0]) { headArt = art(await cover(list[0]), 120, 14); }
    el.innerHTML = table(list, title, sub, headArt);
    if (v === 'pl' || v === 'queue') UI.sortable(el.querySelector('tbody'), 'tr', async (ids) => { const order = [...el.querySelectorAll('tbody tr')].map((tr) => tr.dataset.tid); if (v === 'pl') { const p = S.playlists.find((x) => x.id === S.sel); p.tracks = order; Coll.put('music.playlists', p); } else { const curId = S.queue[S.qi]; S.queue = order; S.qi = S.queue.indexOf(curId); } });
    el.querySelectorAll('tbody tr').forEach((tr) => (tr.draggable = v === 'pl' || v === 'queue'));
  }
  const nowHtml = () => `<div class="mu-now"><div class="mu-now-l"><div class="mu-big" id="mu-big"></div><div style="text-align:center;margin-top:18px"><div class="h1" id="mu-nt">Nothing playing</div><div class="text2" id="mu-na" style="font-size:15px"></div></div><div class="row center" style="gap:8px;margin-top:12px" id="mu-viz-sel"></div><canvas id="mu-viz" style="width:100%;height:140px;margin-top:10px"></canvas></div><div class="mu-now-r"><div class="eyebrow" style="margin-bottom:10px">Lyrics</div><div class="scroll mu-lyr" id="mu-lyr"></div></div></div>`;
  async function renderNow() {
    const t = Media.current?.kind === 'music' ? byId(Media.current.id) : null; const big = $('#mu-big', root); if (!big) return;
    const c = t ? await cover(t) : ''; big.style.backgroundImage = c ? `url('${c}')` : ''; big.innerHTML = c ? '' : icon('disc', '', 90);
    $('#mu-nt', root).textContent = t ? t.title : 'Nothing playing'; $('#mu-na', root).textContent = t ? `${t.artist} — ${t.album}${t.year ? ' (' + t.year + ')' : ''}` : 'Pick a track from your library';
    const vs = $('#mu-viz-sel', root); if (vs && !vs.childElementCount) vs.appendChild(UI.seg([['bars', 'Spectrum'], ['mirror', 'Mirror'], ['radial', 'Radial'], ['wave', 'Waveform']], Store.get('media.visualizer'), (v) => Store.set('media.visualizer', v), 'sm'));
  }
  function attachViz() { stopViz && stopViz(); const c = $('#mu-viz', root); if (c) stopViz = Media.visualize(c, { active: () => App.current === 'music' }); const c2 = $('#mu-mini-viz', root); if (c2) Media.visualize(c2, { mode: () => 'bars', active: () => App.current === 'music' }); }
  function renderBar() {
    const s = Media.state(); const t = s.item?.kind === 'music' ? byId(s.item.id) : null; const bar = $('#mu-bar', root); if (!bar) return;
    bar.querySelector('#mu-b-art').innerHTML = art(s.item?.kind === 'music' ? s.item.art : '', 46, 9);
    bar.querySelector('#mu-b-t').textContent = t ? t.title : s.item ? s.item.title : 'Not playing'; bar.querySelector('#mu-b-a').textContent = t ? t.artist : s.item?.kind === 'radio' ? 'Radio is playing — controls are in Radio' : '';
    bar.querySelector('[data-c=play]').innerHTML = icon(s.playing && s.item?.kind === 'music' ? 'pause' : 'play', '', 20);
    bar.querySelector('[data-c=shuffle]').classList.toggle('on', S.shuffle); const rp = bar.querySelector('[data-c=repeat]'); rp.classList.toggle('on', S.repeat !== 'off'); rp.innerHTML = icon(S.repeat === 'one' ? 'repeat-1' : 'repeat');
    bar.querySelector('[data-c=fav]').style.color = t?.fav ? 'var(--pink)' : ''; bar.querySelector('#mu-vol').value = s.volume; bar.querySelector('[data-c=sleep]').classList.toggle('on', !!s.sleepAt);
  }
  function render() { renderSide(); renderMain(); renderBar(); }

  // ------------------------------------------------------------------ EQ modal
  function eqModal() {
    const g = Store.get('media.eq').slice(); const body = h(`<div><div class="row between" style="margin-bottom:14px"><select class="select" id="eq-p" style="width:200px">${Object.keys(Media.PRESETS).map((p) => `<option ${Store.get('media.eqPreset') === p ? 'selected' : ''}>${p}</option>`).join('')}</select><label class="row" style="gap:8px;font-size:12px">Preamp <input type="range" id="eq-pre" min="-12" max="12" step="0.5" value="0" style="width:140px"></label></div>
      <div class="eq">${Media.BANDS.map((f, i) => `<div class="eq-b"><span class="mono" id="eq-v${i}">${g[i] > 0 ? '+' : ''}${g[i]}</span><input type="range" min="-12" max="12" step="0.5" value="${g[i]}" data-b="${i}" orient="vertical"><span class="faint">${f >= 1000 ? f / 1000 + 'k' : f}</span></div>`).join('')}</div><canvas id="eq-c" style="width:100%;height:90px;margin-top:10px"></canvas></div>`);
    const curve = () => { const c = body.querySelector('#eq-c'); const W = c.clientWidth || 600, H = 90; c.width = W; c.height = H; const x = c.getContext('2d'); x.clearRect(0, 0, W, H); x.strokeStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke(); x.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent'); x.lineWidth = 2; x.beginPath(); g.forEach((v, i) => { const px = (i / (g.length - 1)) * W, py = H / 2 - (v / 12) * (H / 2 - 6); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
    body.addEventListener('input', (e) => { const b = e.target.dataset.b; if (b != null) { g[+b] = +e.target.value; body.querySelector('#eq-v' + b).textContent = (g[b] > 0 ? '+' : '') + g[b]; Media.setEq(g); Store.set('media.eqPreset', 'Custom'); curve(); } if (e.target.id === 'eq-pre') Media.setPreamp(+e.target.value); });
    body.querySelector('#eq-p').onchange = (e) => { const p = Media.PRESETS[e.target.value]; if (!p) return; p.forEach((v, i) => { g[i] = v; body.querySelector(`[data-b="${i}"]`).value = v; body.querySelector('#eq-v' + i).textContent = (v > 0 ? '+' : '') + v; }); Media.setEq(g); Store.set('media.eqPreset', e.target.value); curve(); };
    UI.modal({ title: 'Equalizer', icon: 'sliders', size: 'wide', body, actions: [{ label: 'Reset', onClick: () => { body.querySelector('#eq-p').value = 'Flat'; body.querySelector('#eq-p').dispatchEvent(new Event('change')); return false; } }, { label: 'Done', kind: 'primary' }] });
    setTimeout(curve, 30);
  }

  // ------------------------------------------------------------------ ambient mixer (procedural, live)
  const Ambient = (() => {
    let ctx = null, master = null; const L = {};
    const LAYERS = [['white', 'White noise', 'waves'], ['pink', 'Pink noise', 'waves'], ['brown', 'Brown noise', 'waves'], ['rain', 'Rain', 'cloud-rain'], ['ocean', 'Ocean surf', 'waves'], ['wind', 'Wind', 'wind'], ['fire', 'Fireplace', 'flame'], ['binaural', 'Binaural beat', 'headphones'], ['drone', 'Warm drone', 'music']];
    const BEATS = [['Delta 2 Hz · deep sleep', 2], ['Theta 6 Hz · meditation', 6], ['Alpha 10 Hz · relaxed focus', 10], ['Beta 18 Hz · alertness', 18], ['Gamma 40 Hz · concentration', 40]];
    const st = { vol: {}, beat: 10, carrier: 200, master: 0.7, timer: 0 }; let timerT = null;
    function noiseBuf(kind) { const n = ctx.sampleRate * 4; const b = ctx.createBuffer(2, n, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (kind === 'white') d[i] = w * 0.35; else if (kind === 'pink') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09; b6 = w * 0.115926; } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } } } return b; }
    function src(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; }
    function build(k) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(master); let nodes = [];
      if (k === 'white' || k === 'pink' || k === 'brown') { const s = src(noiseBuf(k)); s.connect(g); nodes = [s]; }
      if (k === 'rain') { const s = src(noiseBuf('pink')); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000; s.connect(hp).connect(lp).connect(g); const drops = ctx.createGain(); drops.gain.value = 0.6; drops.connect(g); const iv = setInterval(() => { if (!ctx || g.gain.value < 0.01) return; for (let i = 0; i < 4; i++) { const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = 2500 + Math.random() * 3500; const t = ctx.currentTime + Math.random() * 0.1; e.gain.setValueAtTime(0.05 * Math.random(), t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.03); o.connect(e).connect(drops); o.start(t); o.stop(t + 0.05); } }, 90); nodes = [s, { stop: () => clearInterval(iv) }]; }
      if (k === 'ocean') { const s = src(noiseBuf('brown')); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; const am = ctx.createGain(); am.gain.value = 0.5; const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 0.45; lfo.connect(lg).connect(am.gain); lfo.start(); s.connect(lp).connect(am).connect(g); nodes = [s, lfo]; }
      if (k === 'wind') { const s = src(noiseBuf('pink')); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.5; bp.frequency.value = 500; const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13; const lg = ctx.createGain(); lg.gain.value = 320; lfo.connect(lg).connect(bp.frequency); lfo.start(); s.connect(bp).connect(g); nodes = [s, lfo]; }
      if (k === 'fire') { const s = src(noiseBuf('brown')); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; s.connect(lp).connect(g); const iv = setInterval(() => { if (!ctx || g.gain.value < 0.01) return; if (Math.random() < 0.55) { const b = ctx.createBufferSource(); const n = ctx.createBuffer(1, 600, ctx.sampleRate); const d = n.getChannelData(0); for (let i = 0; i < 600; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / 600, 4); b.buffer = n; const e = ctx.createGain(); e.gain.value = 0.2 + Math.random() * 0.6; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500 + Math.random() * 2000; b.connect(hp).connect(e).connect(g); b.start(); } }, 70); nodes = [s, { stop: () => clearInterval(iv) }]; }
      if (k === 'binaural') { const m = ctx.createChannelMerger(2); const l = ctx.createOscillator(), r = ctx.createOscillator(); l.frequency.value = st.carrier; r.frequency.value = st.carrier + st.beat; const gl = ctx.createGain(), gr = ctx.createGain(); gl.gain.value = gr.gain.value = 0.25; l.connect(gl).connect(m, 0, 0); r.connect(gr).connect(m, 0, 1); m.connect(g); l.start(); r.start(); nodes = [l, r]; L._bin = { l, r }; }
      if (k === 'drone') { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 3; lp.connect(g); const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05; const lg = ctx.createGain(); lg.gain.value = 300; lfo.connect(lg).connect(lp.frequency); lfo.start(); nodes = [lfo]; [55, 82.41, 110, 164.81].forEach((f) => [-6, 6].forEach((dt) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; const og = ctx.createGain(); og.gain.value = 0.06; o.connect(og).connect(lp); o.start(); nodes.push(o); })); }
      L[k] = { g, nodes };
    }
    function ensure() { if (ctx) return; ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = st.master; master.connect(ctx.destination); }
    function set(k, v) { ensure(); if (!L[k] && v > 0) build(k); st.vol[k] = v; if (L[k]) L[k].g.gain.setTargetAtTime(v * (k === 'binaural' ? 1.2 : 1), ctx.currentTime, 0.25); paintState(); }
    function stopAll() { Object.keys(L).forEach((k) => { if (k.startsWith('_')) return; L[k].g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); st.vol[k] = 0; }); setTimeout(() => { Object.keys(L).forEach((k) => { if (k.startsWith('_')) return; L[k].nodes.forEach((n) => { try { n.stop(); } catch { } }); delete L[k]; }); }, 1500); paintState(); }
    function paintState() { const on = Object.values(st.vol).some((v) => v > 0); App.setBadge('music', on ? '♫' : ''); }
    const PRESETS = { 'Deep focus': { brown: 0.5, binaural: 0.35, drone: 0.15 }, 'Rainy café': { rain: 0.6, pink: 0.15, fire: 0.3 }, 'Ocean sleep': { ocean: 0.65, brown: 0.2 }, 'Campfire night': { fire: 0.6, wind: 0.25 }, 'Storm': { rain: 0.8, wind: 0.5, brown: 0.3 }, 'Meditation': { drone: 0.4, binaural: 0.3 } };
    function render(el) {
      el.innerHTML = `<div class="page" style="max-width:1000px"><div class="page-h"><div><div class="h1">Ambient mixer</div><div class="muted">Real-time procedural soundscapes — generated live, nothing is downloaded. Use headphones for binaural beats.</div></div><button class="btn danger" id="am-stop">${icon('stop')}Stop all</button></div>
        <div class="row wrap" style="gap:8px;margin-bottom:16px">${Object.keys(PRESETS).map((p) => `<button class="chip" data-preset="${p}">${icon('sparkles', '', 13)}${p}</button>`).join('')}</div>
        <div class="grid g3">${LAYERS.map(([k, l, ic]) => `<div class="card pad am-l ${st.vol[k] > 0 ? 'on' : ''}" data-k="${k}"><div class="row between"><span class="row" style="gap:10px"><span class="am-ic">${icon(ic, '', 20)}</span><b>${l}</b></span><span class="mono faint" id="am-v-${k}">${Math.round((st.vol[k] || 0) * 100)}%</span></div><input type="range" min="0" max="1" step="0.01" value="${st.vol[k] || 0}" data-vol="${k}" style="width:100%;margin-top:14px">${k === 'binaural' ? `<select class="select sm" id="am-beat" style="width:100%;margin-top:10px">${BEATS.map(([n, f]) => `<option value="${f}" ${st.beat === f ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}</div>`).join('')}</div>
        <div class="card pad row" style="gap:16px;margin-top:14px"><span class="row" style="gap:8px">${icon('volume')}Master</span><input type="range" id="am-master" min="0" max="1" step="0.01" value="${st.master}" style="flex:1"><span class="row" style="gap:8px">${icon('timer')}Stop after</span><select class="select sm" id="am-timer" style="width:120px">${[[0, 'Never'], [15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour'], [90, '90 min'], [120, '2 hours']].map(([v, l]) => `<option value="${v}" ${st.timer == v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>`;
      el.querySelectorAll('[data-vol]').forEach((r) => (r.oninput = () => { set(r.dataset.vol, +r.value); el.querySelector('#am-v-' + r.dataset.vol).textContent = Math.round(r.value * 100) + '%'; r.closest('.am-l').classList.toggle('on', +r.value > 0); }));
      el.querySelector('#am-beat').onchange = (e) => { st.beat = +e.target.value; if (L._bin) L._bin.r.frequency.setTargetAtTime(st.carrier + st.beat, ctx.currentTime, 0.5); };
      el.querySelector('#am-master').oninput = (e) => { st.master = +e.target.value; ensure(); master.gain.setTargetAtTime(st.master, ctx.currentTime, 0.1); };
      el.querySelector('#am-timer').onchange = (e) => { st.timer = +e.target.value; clearTimeout(timerT); if (st.timer) { timerT = setTimeout(() => { stopAll(); render(el); App.notify('Ambient mixer', 'Sleep timer finished', { sound: false }); }, st.timer * 60000); UI.toast(`Soundscape stops in ${st.timer} min`, 'info'); } };
      el.querySelector('#am-stop').onclick = () => { stopAll(); setTimeout(() => render(el), 50); };
      el.querySelectorAll('[data-preset]').forEach((b) => (b.onclick = () => { LAYERS.forEach(([k]) => set(k, PRESETS[b.dataset.preset][k] || 0)); render(el); }));
    }
    return { render, stopAll };
  })();

  // ------------------------------------------------------------------ actions
  async function addFolder() { const f = await api('openFolderDialog', 'Add music folder'); if (!f) return; const fs = Store.get('media.musicFolders'); if (!fs.includes(f)) Store.set('media.musicFolders', [...fs, f]); scan([f]); }
  async function addToPlaylist(ids) {
    const items = S.playlists.map((p) => ({ label: p.name, icon: 'list', fn: async () => { p.tracks = [...new Set([...(p.tracks || []), ...ids])]; await Coll.put('music.playlists', p); UI.toast(`Added to ${p.name}`, 'ok'); renderSide(); } }));
    items.push('-', { label: 'New playlist…', icon: 'plus', fn: async () => { const n = await UI.prompt('Playlist name'); if (!n) return; const p = await Coll.put('music.playlists', { name: n, tracks: ids, created: Date.now() }); S.playlists.push(p); renderSide(); UI.toast(`Created ${n}`, 'ok'); } });
    return items;
  }
  async function trackMenu(x, y, t) {
    UI.menu(x, y, [{ label: 'Play', icon: 'play', fn: () => playList([t.id]) }, { label: 'Play next', icon: 'corner-up-right', fn: () => { S.queue.splice(S.qi + 1, 0, t.id); UI.toast('Will play next', 'ok'); } }, { label: 'Add to queue', icon: 'list', fn: () => { S.queue.push(t.id); if (S.qi < 0) { S.qi = 0; playCurrent(); } renderSide(); } },
      { label: 'Add to playlist…', icon: 'plus', fn: async () => UI.menu(x + 20, y + 20, await addToPlaylist([t.id])) }, '-', { label: 'Go to album', icon: 'disc', fn: () => { S.view = 'album'; S.sel = t.album; render(); } }, { label: 'Go to artist', icon: 'user', fn: () => { S.view = 'artist'; S.sel = t.artist; render(); } }, { label: 'Show in folder', icon: 'folder', fn: () => api('revealInFolder', t.path) },
      ...(S.view === 'pl' ? [{ label: 'Remove from playlist', icon: 'x', fn: async () => { const p = S.playlists.find((z) => z.id === S.sel); p.tracks = p.tracks.filter((id) => id !== t.id); await Coll.put('music.playlists', p); render(); } }] : []),
      { label: 'Remove from library', icon: 'trash', danger: true, fn: async () => { await Coll.del('music.tracks', t.id); S.tracks = S.tracks.filter((z) => z.id !== t.id); render(); } }]);
  }

  App.register({
    id: 'music', title: 'Music & Audio', navTitle: 'Music', subtitle: 'Library · playlists · EQ · ambient mixer', icon: 'music', group: 'Media',
    commands: [{ label: 'Music: Ambient mixer', icon: 'waves', run: () => App.go('music', { view: 'ambient' }) }, { label: 'Music: Add music folder', icon: 'folder-open', run: () => addFolder() }],
    async mount(el) {
      root = el;
      el.innerHTML = `<style>
        .mu{display:grid;grid-template-rows:minmax(0,1fr) auto;height:100%}.cov{display:grid;place-items:center;background:var(--surface-3) center/cover;color:var(--faint);flex:none}
        .mu-card{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:14px;cursor:pointer;min-width:0}.mu-card:hover{background:var(--hover)}.mu-art{aspect-ratio:1;border-radius:12px;background:var(--surface-2) center/cover;display:grid;place-items:center;color:var(--faint);box-shadow:var(--shadow)}
        .mu-t tr{cursor:default}.mu-t tr.on td{background:var(--accent-soft)}.mu-bar{display:grid;grid-template-columns:minmax(220px,1fr) minmax(320px,2fr) minmax(220px,1fr);gap:16px;align-items:center;padding:10px 18px;border-top:1px solid var(--border);background:var(--surface)}
        .mu-now{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:30px;padding:30px;height:100%;min-height:0}.mu-now-l{display:flex;flex-direction:column;align-items:center;justify-content:center}.mu-big{width:min(360px,40vh);aspect-ratio:1;border-radius:22px;background:var(--surface-2) center/cover;display:grid;place-items:center;color:var(--faint);box-shadow:0 30px 80px -20px #000}
        .mu-now-r{display:flex;flex-direction:column;min-height:0}.mu-lyr{flex:1;min-height:0;font-size:17px;line-height:1.6}.mu-lyr p{margin:8px 0;color:var(--faint);transition:.3s}.mu-lyr p.on{color:var(--text);font-weight:650;font-size:20px}
        .eq{display:flex;justify-content:space-between;gap:6px}.eq-b{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:11px}.eq-b input{writing-mode:vertical-lr;direction:rtl;height:160px;width:6px}
        .am-l.on{border-color:var(--accent-line);background:color-mix(in oklab,var(--accent) 6%,var(--surface))}.am-ic{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;background:var(--surface-3);color:var(--accent-2)}
      </style>
      <div class="mu"><div class="split" style="grid-template-columns:230px minmax(0,1fr)"><div class="panel-col"><div style="padding:12px"><div class="input-icon">${icon('search')}<input class="input sm" id="mu-q" placeholder="Search library…"></div></div><div class="scroll grow" id="mu-nav"></div><div style="padding:10px;border-top:1px solid var(--border)" class="row"><button class="btn sm grow" data-act="addfolder">${icon('folder-open')}Add folder</button><button class="btn icon sm" data-act="rescan" data-tip="Rescan">${icon('refresh')}</button></div></div><div class="scroll" id="mu-main" style="min-height:0"></div></div>
        <div class="mu-bar" id="mu-bar"><div class="row" style="gap:12px;min-width:0"><span id="mu-b-art"></span><div style="min-width:0"><div class="truncate" id="mu-b-t" style="font-weight:600"></div><div class="truncate faint" id="mu-b-a" style="font-size:12px"></div></div><button class="btn icon sm ghost" data-c="fav">${icon('heart')}</button></div>
          <div class="col" style="gap:4px"><div class="row center" style="gap:6px"><button class="btn icon sm ghost" data-c="shuffle" data-tip="Shuffle">${icon('shuffle')}</button><button class="btn icon ghost" data-c="prev">${icon('skip-back')}</button><button class="btn icon lg primary round" data-c="play"></button><button class="btn icon ghost" data-c="next">${icon('skip-forward')}</button><button class="btn icon sm ghost" data-c="repeat" data-tip="Repeat">${icon('repeat')}</button></div><div class="row" style="gap:10px"><input type="range" id="mu-seek" min="0" max="0" step="0.1" value="0" style="flex:1"><span class="mono faint" id="mu-time" style="font-size:11px;min-width:84px;text-align:right">0:00 / 0:00</span></div></div>
          <div class="row" style="gap:6px;justify-content:flex-end"><canvas id="mu-mini-viz" style="width:70px;height:26px"></canvas><button class="btn icon sm ghost" data-c="eq" data-tip="Equalizer">${icon('sliders')}</button><button class="btn icon sm ghost" data-c="sleep" data-tip="Sleep timer">${icon('moon')}</button><select class="select sm" id="mu-rate" style="width:66px" data-tip="Speed">${[0.75, 1, 1.25, 1.5, 2].map((r) => `<option value="${r}" ${r === 1 ? 'selected' : ''}>${r}×</option>`).join('')}</select><button class="btn icon sm ghost" data-c="mute">${icon('volume')}</button><input type="range" id="mu-vol" min="0" max="1" step="0.01" style="width:90px"></div></div></div>`;
      el.addEventListener('click', async (e) => {
        const nav = e.target.closest('[data-nav]'); if (nav) { S.view = nav.dataset.nav; S.sel = null; render(); return; }
        const pl = e.target.closest('[data-pl]'); if (pl) { S.view = 'pl'; S.sel = pl.dataset.pl; render(); return; }
        if (e.target.closest('#pl-add')) { const n = await UI.prompt('New playlist name'); if (n) { const p = await Coll.put('music.playlists', { name: n, tracks: [], created: Date.now() }); S.playlists.push(p); S.view = 'pl'; S.sel = p.id; render(); } return; }
        const op = e.target.closest('[data-open]'); if (op) { S.view = { albums: 'album', artists: 'artist', genres: 'genre' }[S.view]; S.sel = op.dataset.open; render(); return; }
        const so = e.target.closest('[data-sort]'); if (so && S.view === 'songs') { S.sort = { k: so.dataset.sort, d: S.sort.k === so.dataset.sort ? -S.sort.d : 1 }; renderMain(); return; }
        const fv = e.target.closest('[data-fav]'); if (fv) { const t = byId(fv.dataset.fav); t.fav = !t.fav; Coll.put('music.tracks', t); renderMain(); renderBar(); return; }
        const mo = e.target.closest('[data-more]'); if (mo) { const r = mo.getBoundingClientRect(); trackMenu(r.left, r.bottom, byId(mo.dataset.more)); return; }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'addfolder') addFolder(); if (a === 'rescan') scan(Store.get('media.musicFolders'));
        if (a === 'playall' || a === 'shuffleall') { const l = songsFor(); if (!l.length) return; S.shuffle = a === 'shuffleall'; playList(l.map((t) => t.id), S.shuffle ? Math.floor(Math.random() * l.length) : 0); }
        const c = e.target.closest('[data-c]')?.dataset.c; if (!c) return;
        if (c === 'play') { if (Media.current?.kind === 'music') Media.toggle(); else if (S.queue.length) playCurrent(); else { const l = songsFor(); if (l.length) playList(l.map((t) => t.id)); } }
        if (c === 'next') next(); if (c === 'prev') prev(); if (c === 'shuffle') { S.shuffle = !S.shuffle; renderBar(); } if (c === 'repeat') { S.repeat = { off: 'all', all: 'one', one: 'off' }[S.repeat]; renderBar(); }
        if (c === 'eq') eqModal(); if (c === 'mute') Media.setMuted(!Media.audio.muted);
        if (c === 'fav') { const t = byId(Media.current?.id); if (t) { t.fav = !t.fav; Coll.put('music.tracks', t); renderBar(); renderMain(true); } }
        if (c === 'sleep') { const r = e.target.closest('[data-c]').getBoundingClientRect(); UI.menu(r.left, r.top - 260, [[0, 'Off'], [15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], [90, '90 minutes']].map(([m, l]) => ({ label: l, icon: 'moon', fn: () => Media.sleep(m) }))); }
      });
      el.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-tid]'); if (tr) { const l = songsFor(); playList(l.map((t) => t.id), +tr.dataset.i); } });
      el.addEventListener('contextmenu', (e) => { const tr = e.target.closest('tr[data-tid]'); if (tr) { e.preventDefault(); trackMenu(e.clientX, e.clientY, byId(tr.dataset.tid)); } });
      $('#mu-q', el).oninput = debounce((e) => { S.q = e.target.value; renderMain(); }, 150);
      const sk = $('#mu-seek', el); sk.addEventListener('pointerdown', () => (sk.dragging = true)); sk.addEventListener('change', () => { sk.dragging = false; if (Media.current?.kind === 'music') Media.seek(+sk.value); });
      $('#mu-vol', el).oninput = (e) => Media.setVolume(+e.target.value);
      $('#mu-rate', el).onchange = (e) => Media.setRate(+e.target.value);
      el.addEventListener('keydown', (e) => { if (e.target.matches('input,textarea,select')) return; if (e.code === 'Space') { e.preventDefault(); Media.toggle(); } if (e.key === 'ArrowRight') Media.skip(5); if (e.key === 'ArrowLeft') Media.skip(-5); });
      el.tabIndex = -1;
      await loadLib(); render(); attachViz();
      if (!S.tracks.length || !Store.get('music.scanned')) { Store.set('music.scanned', true); scan(Store.get('media.musicFolders'), true); }
    },
    show(p) { if (p && p.view) { S.view = p.view; render(); } renderBar(); attachViz(); },
  });
})();
