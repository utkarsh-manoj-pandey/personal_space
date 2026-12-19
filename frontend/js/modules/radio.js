/* Internet Radio — 50k+ stations via radio-browser.info (key-less): browse, search, map, favourites, now-playing (ICY), recording, EQ. */
(function () {
  'use strict';
  const S = { tab: 'top', list: [], favs: [], recent: [], q: '', country: Store.get('radio.country') || '', tag: '', lang: '', server: null, playing: null, meta: null, metaT: null, recT: null, map: null };
  let root;
  const API = async (path, ttl = 1800) => {
    if (!S.server) { try { const s = await Net.json('https://all.api.radio-browser.info/json/servers', { ttl: 86400, timeout: 8000 }); S.server = 'https://' + pick(s).name; } catch { S.server = 'https://de1.api.radio-browser.info'; } }
    try { return await Net.json(S.server + path, { ttl, timeout: 15000 }); } catch (e) { S.server = 'https://de1.api.radio-browser.info'; return Net.json(S.server + path, { ttl, timeout: 15000 }); }
  };
  const norm = (s) => ({ uuid: s.stationuuid || s.uuid, name: (s.name || '').trim(), url: s.url_resolved || s.url, favicon: s.favicon || '', cc: s.countrycode || s.cc || '', country: s.country || '', tags: (s.tags || '').split(',').filter(Boolean).slice(0, 5).join(','), codec: s.codec || '', bitrate: s.bitrate || 0, votes: s.votes || 0, clicks: s.clickcount || 0, lang: s.language || '', home: s.homepage || '', lat: s.geo_lat, lon: s.geo_long, hls: s.hls });
  const usable = (s) => s.url && !s.hls && !/\.m3u8(\?|$)/i.test(s.url);

  async function load() {
    const box = $('#rd-list', root); box.innerHTML = UI.skel(10, 52);
    const hb = Store.get('radio.hideBroken') ? '&hidebroken=true' : '';
    try {
      let rows;
      if (S.tab === 'favs') rows = S.favs; else if (S.tab === 'recent') rows = S.recent;
      else if (S.tab === 'top') rows = await API(`/json/stations/topvote/150?${hb}`);
      else if (S.tab === 'trending') rows = await API(`/json/stations/topclick/150?${hb}`, 900);
      else if (S.tab === 'country') rows = S.country ? await API(`/json/stations/bycountrycodeexact/${S.country}?order=votes&reverse=true&limit=300${hb}`) : null;
      else if (S.tab === 'genre') rows = S.tag ? await API(`/json/stations/bytagexact/${encodeURIComponent(S.tag)}?order=votes&reverse=true&limit=300${hb}`) : null;
      else if (S.tab === 'lang') rows = S.lang ? await API(`/json/stations/bylanguageexact/${encodeURIComponent(S.lang)}?order=votes&reverse=true&limit=300${hb}`) : null;
      else if (S.tab === 'search') rows = S.q ? await API(`/json/stations/search?name=${encodeURIComponent(S.q)}&order=votes&reverse=true&limit=200${hb}`, 600) : [];
      if (rows === null) return pickerView();
      S.list = rows.map((r) => (r.uuid ? r : norm(r))).filter(usable);
      if (S.tab === 'map') return;
      renderList();
    } catch (e) { box.innerHTML = UI.empty('wifi-off', 'Station directory unreachable', esc(e.message)); }
  }
  async function pickerView() {
    const box = $('#rd-list', root);
    if (S.tab === 'country') { const cs = await API('/json/countries?order=stationcount&reverse=true&hidebroken=true', 86400); box.innerHTML = `<div class="grid auto-fill" style="--min:200px;padding:14px">${cs.filter((c) => c.iso_3166_1 && c.stationcount > 2).map((c) => `<div class="card hoverable" style="padding:10px 12px" data-country="${c.iso_3166_1}"><div class="row" style="gap:10px">${UI.flag(c.iso_3166_1)}<div class="grow" style="min-width:0"><div class="truncate" style="font-weight:550">${esc(c.name)}</div><div class="faint" style="font-size:11.5px">${fmt.num(c.stationcount)} stations</div></div></div></div>`).join('')}</div>`; }
    if (S.tab === 'genre') { const ts = await API('/json/tags?order=stationcount&reverse=true&limit=220&hidebroken=true', 86400); const mx = ts[0]?.stationcount || 1; box.innerHTML = `<div style="padding:16px;display:flex;flex-wrap:wrap;gap:8px">${ts.filter((t) => t.name.length < 26 && !/^(usa|united states|english|news talk)$/i.test(t.name)).map((t) => `<span class="chip" data-tag="${attr(t.name)}" style="font-size:${11 + Math.round((t.stationcount / mx) * 7)}px;height:auto;padding:5px 12px">${esc(t.name)} <span class="faint">${fmt.compact(t.stationcount)}</span></span>`).join('')}</div>`; }
    if (S.tab === 'lang') { const ls = await API('/json/languages?order=stationcount&reverse=true&limit=120&hidebroken=true', 86400); box.innerHTML = `<div class="grid auto-fill" style="--min:180px;padding:14px">${ls.filter((l) => l.name && l.stationcount > 5).map((l) => `<div class="card hoverable" style="padding:10px 12px" data-lang="${attr(l.name)}"><div style="font-weight:550;text-transform:capitalize">${esc(l.name)}</div><div class="faint" style="font-size:11.5px">${fmt.num(l.stationcount)} stations</div></div>`).join('')}</div>`; }
  }
  const favIds = () => new Set(S.favs.map((f) => f.uuid));
  function renderList() {
    const box = $('#rd-list', root); const fv = favIds(); const filt = $('#rd-filter', root)?.value?.toLowerCase() || '';
    const list = S.list.filter((s) => !filt || (s.name + s.tags + s.country).toLowerCase().includes(filt));
    const head = S.tab === 'country' && S.country ? `<div class="row" style="gap:10px;padding:12px 16px;border-bottom:1px solid var(--border)"><button class="btn sm ghost" data-back>${icon('arrow-left')}Countries</button>${UI.flag(S.country)}<b>${esc(GeoKit.byA2[S.country]?.properties.n || S.country)}</b><span class="faint">${list.length} stations</span></div>` : S.tab === 'genre' && S.tag ? `<div class="row" style="gap:10px;padding:12px 16px;border-bottom:1px solid var(--border)"><button class="btn sm ghost" data-back>${icon('arrow-left')}Genres</button><b>#${esc(S.tag)}</b><span class="faint">${list.length} stations</span></div>` : S.tab === 'lang' && S.lang ? `<div class="row" style="gap:10px;padding:12px 16px;border-bottom:1px solid var(--border)"><button class="btn sm ghost" data-back>${icon('arrow-left')}Languages</button><b style="text-transform:capitalize">${esc(S.lang)}</b><span class="faint">${list.length} stations</span></div>` : '';
    box.innerHTML = head + (list.length ? list.map((s, i) => `<div class="rd-row ${S.playing?.uuid === s.uuid ? 'on' : ''}" data-i="${S.list.indexOf(s)}"><div class="rd-logo">${s.favicon ? `<img src="${attr(s.favicon)}" loading="lazy" onerror="this.remove()">` : ''}${icon('radio')}</div><div class="grow" style="min-width:0"><div class="row" style="gap:6px"><b class="truncate">${esc(s.name)}</b>${S.playing?.uuid === s.uuid ? '<span class="live-dot"></span>' : ''}</div><div class="faint truncate" style="font-size:11.5px">${s.cc ? UI.flag(s.cc, 20) + ' ' : ''}${esc(s.tags.split(',').join(' · ') || s.country)}</div></div><span class="badge mono">${esc(s.codec || '?')}${s.bitrate ? ' ' + s.bitrate + 'k' : ''}</span><span class="faint mono" style="font-size:11px;width:64px;text-align:right">${s.votes ? fmt.compact(s.votes) + ' ♥' : ''}</span><button class="btn icon sm ghost" data-fav="${S.list.indexOf(s)}" style="color:${fv.has(s.uuid) ? 'var(--warn)' : 'var(--faint)'}">${icon('star')}</button></div>`).join('') : UI.empty('radio', S.tab === 'favs' ? 'No favourites yet' : S.tab === 'search' ? (S.q ? 'No stations found' : 'Search 50,000+ stations') : 'No stations', S.tab === 'favs' ? 'Star stations to keep them here.' : ''));
  }

  // ---------------------------------------------------------------- playback
  async function play(s) {
    S.playing = s; S.meta = null; Media.play({ kind: 'radio', id: s.uuid, src: s.url, title: s.name, artist: [s.country || s.cc, s.tags.split(',')[0]].filter(Boolean).join(' · '), art: s.favicon });
    S.recent = [s, ...S.recent.filter((x) => x.uuid !== s.uuid)].slice(0, 40); Coll.put('radio.state', { id: 'recent', items: S.recent });
    if (s.uuid && !s.custom) API(`/json/url/${s.uuid}`, 0).catch(() => { });
    renderNow(); renderList(); pollMeta();
  }
  async function pollMeta() {
    clearTimeout(S.metaT); const s = S.playing; if (!s || Media.current?.kind !== 'radio') return;
    try { const m = await icyMeta(s.url); if (S.playing !== s) return; S.meta = m; if (m.title) { Media.current.artist = m.title; Bus.emit('media:item', Media.current); if (S.lastTitle !== m.title) { S.lastTitle = m.title; S.songs = [{ t: m.title, at: Date.now() }, ...(S.songs || [])].slice(0, 20); } } renderNow(); } catch { }
    S.metaT = setTimeout(pollMeta, 20000);
  }
  function renderNow() {
    const el = $('#rd-now', root); if (!el) return; const s = S.playing; const st = Media.state(); const isMine = st.item?.kind === 'radio';
    if (!s) { el.innerHTML = `<div class="empty" style="height:100%">${icon('radio')}<b>Tune in</b><span>Pick any station — ${'50,000+'} live streams worldwide.</span></div>`; return; }
    const fv = favIds().has(s.uuid);
    el.innerHTML = `<div class="col" style="height:100%;min-height:0"><div class="rd-hero"><div class="rd-art">${s.favicon ? `<img src="${attr(s.favicon)}" onerror="this.remove()">` : ''}${icon('radio', '', 54)}</div>
      <div class="row center" style="gap:8px;margin-top:14px">${isMine && st.playing ? '<span class="live-dot"></span><b style="font-size:11px;letter-spacing:.1em;color:#fca5a5">LIVE</b>' : isMine && st.buffering ? '<span class="spinner"></span><span class="faint">Buffering…</span>' : '<span class="faint">Stopped</span>'}</div>
      <div class="h2" style="text-align:center;margin-top:6px">${esc(s.name)}</div><div class="faint" style="text-align:center;font-size:12.5px">${s.cc ? UI.flag(s.cc, 20) + ' ' : ''}${esc(s.country || s.cc)}${s.lang ? ' · ' + esc(s.lang) : ''}</div>
      <div class="rd-song">${S.meta?.title ? `${icon('music', '', 14)} <b>${esc(S.meta.title)}</b>` : `<span class="faint">${S.meta ? 'Song info not broadcast by this station' : 'Checking now-playing info…'}</span>`}</div>
      <canvas id="rd-viz" style="width:100%;height:80px;margin-top:6px"></canvas>
      <div class="row center" style="gap:8px;margin-top:8px"><button class="btn icon lg primary round" data-c="toggle">${icon(isMine && st.playing ? 'pause' : 'play', '', 20)}</button><button class="btn icon ${fv ? 'on' : ''}" data-c="fav" style="color:${fv ? 'var(--warn)' : ''}">${icon('star')}</button><button class="btn icon ${Media.recording ? 'danger' : ''}" data-c="rec" data-tip="${Media.recording ? 'Stop & save recording' : 'Record stream'}">${icon(Media.recording ? 'stop' : 'mic')}</button><button class="btn icon" data-c="eq" data-tip="Equalizer">${icon('sliders')}</button><button class="btn icon ${st.sleepAt ? 'on' : ''}" data-c="sleep" data-tip="Sleep timer">${icon('moon')}</button>${s.home ? `<button class="btn icon" data-c="home" data-tip="Station website">${icon('globe')}</button>` : ''}</div>
      <div class="row" style="gap:8px;margin-top:12px;width:100%">${icon('volume', 'faint')}<input type="range" id="rd-vol" min="0" max="1" step="0.01" value="${st.volume}" style="flex:1"></div>${Media.recording ? `<div class="badge bad" style="margin-top:8px">${icon('mic', '', 11)} Recording · <span id="rd-rt">${fmt.dur((Date.now() - Media.recStarted) / 1000)}</span></div>` : ''}</div>
      <div class="kv" style="padding:12px 16px;border-top:1px solid var(--border)"><span>Codec</span><span>${esc(s.codec || S.meta?.type || '—')}</span><span>Bitrate</span><span>${s.bitrate || S.meta?.bitrate || '—'} kbps</span><span>Votes</span><span>${fmt.num(s.votes)}</span><span>Tags</span><span class="truncate">${esc(s.tags || S.meta?.genre || '—')}</span></div>
      ${S.songs?.length ? `<div class="eyebrow" style="padding:10px 16px 4px">Recently heard</div><div class="scroll" style="padding:0 16px 12px;font-size:12px">${S.songs.map((x) => `<div class="row between" style="padding:4px 0;border-bottom:1px solid var(--border)"><span class="truncate">${esc(x.t)}</span><span class="faint">${fmt.time(x.at)}</span></div>`).join('')}</div>` : ''}</div>`;
    Media.visualize($('#rd-viz', el), { mode: () => 'mirror', active: () => App.current === 'radio' });
    $('#rd-vol', el).oninput = (e) => Media.setVolume(+e.target.value);
    clearInterval(S.recT); if (Media.recording) S.recT = setInterval(() => { const t = $('#rd-rt', root); if (t) t.textContent = fmt.dur((Date.now() - Media.recStarted) / 1000); }, 1000);
  }
  async function toggleFav(s) { const fv = favIds(); if (fv.has(s.uuid)) S.favs = S.favs.filter((x) => x.uuid !== s.uuid); else S.favs.unshift(s); await Coll.put('radio.state', { id: 'favs', items: S.favs }); renderList(); renderNow(); }
  async function mapView() {
    const box = $('#rd-list', root); box.innerHTML = `<div style="position:relative;height:100%"><div id="rd-map" style="position:absolute;inset:0"></div><div class="glass" style="position:absolute;left:12px;top:12px;z-index:500;padding:8px 12px;border-radius:10px;font-size:12px">Stations with known locations · zoom in and click a dot to play</div></div>`;
    S.map = GeoKit.createMap($('#rd-map', root), { center: [25, 10], zoom: 2.5 });
    const rows = (await API('/json/stations/search?has_geo_info=true&order=votes&reverse=true&limit=3000&hidebroken=true', 86400)).map(norm).filter(usable);
    const g = L.layerGroup().addTo(S.map); rows.forEach((s) => { if (s.lat == null) return; L.circleMarker([s.lat, s.lon], { radius: 3.5, color: '#34d399', weight: 0, fillOpacity: 0.85 }).bindTooltip(`<b>${esc(s.name)}</b><br>${esc(s.tags.split(',').slice(0, 2).join(' · '))}`).on('click', () => play(s)).addTo(g); });
    UI.toast(`${rows.length} geolocated stations on the map`, 'info');
  }
  async function addCustom() {
    const r = await UI.formModal({ title: 'Add stream URL', icon: 'radio', fields: [{ key: 'name', label: 'Station name', autofocus: true }, { key: 'url', label: 'Stream URL (MP3/AAC/Ogg/Opus)', span: 2, placeholder: 'https://…' }, { key: 'tags', label: 'Genre / tags' }, { key: 'cc', label: 'Country code' }] });
    if (!r || !r.url) return; const s = { uuid: 'c-' + hash(r.url), name: r.name || r.url, url: r.url, tags: r.tags || '', cc: (r.cc || '').toUpperCase(), custom: true, favicon: '', votes: 0, codec: '', bitrate: 0 };
    try { const h = await api('testRadioStreamHealth', r.url); if (h && h.reachable === false) UI.toast('Warning: stream did not respond to a health check', 'warn'); } catch { }
    S.favs.unshift(s); await Coll.put('radio.state', { id: 'favs', items: S.favs }); S.tab = 'favs'; renderTabs(); load(); play(s);
  }
  function exportM3u() { const m = '#EXTM3U\n' + S.favs.map((s) => `#EXTINF:-1 tvg-logo="${s.favicon}" group-title="${s.tags.split(',')[0] || ''}",${s.name}\n${s.url}`).join('\n'); api('saveTextAs', 'aether-radio-favourites.m3u', 'M3U playlist (*.m3u)', m).then((r) => r && r.path && UI.toast('Exported ' + S.favs.length + ' stations', 'ok')); }
  async function importM3u() { const ps = await api('openFilesDialog', 'Import playlist', 'Playlists (*.m3u *.m3u8 *.pls)'); if (!ps || !ps[0]) return; const f = await api('readTextFile', ps[0]); let name = ''; let n = 0; for (const line of f.text.split(/\r?\n/)) { const l = line.trim(); if (l.startsWith('#EXTINF')) name = l.split(',').slice(1).join(',').trim(); else if (/^File\d+=/i.test(l)) { const u = l.split('=')[1]; S.favs.push({ uuid: 'c-' + hash(u), name: name || u, url: u, tags: '', cc: '', custom: true }); n++; } else if (/^https?:\/\//.test(l)) { S.favs.push({ uuid: 'c-' + hash(l), name: name || l, url: l, tags: '', cc: '', custom: true }); name = ''; n++; } } await Coll.put('radio.state', { id: 'favs', items: S.favs }); UI.toast(`Imported ${n} streams`, 'ok'); S.tab = 'favs'; renderTabs(); load(); }

  const TABS = [['top', 'Top', 'trending-up'], ['trending', 'Trending', 'flame'], ['country', 'Countries', 'flag'], ['genre', 'Genres', 'tag'], ['lang', 'Languages', 'language'], ['map', 'Map', 'globe'], ['favs', 'Favourites', 'star'], ['recent', 'History', 'history'], ['search', 'Search', 'search']];
  function renderTabs() { const t = $('#rd-tabs', root); t.innerHTML = ''; t.appendChild(UI.seg(TABS.map(([k, l, ic]) => [k, l, ic]), S.tab, (v) => { S.tab = v; if (v === 'country') S.country = S.country || ''; if (v === 'map') mapView(); else load(); }, 'sm')); }
  Bus.on('media:state', (s) => { if (root && (s.item?.kind === 'radio' || !s.item)) renderNow(); });
  Bus.on('media:error', ({ item }) => { if (item?.kind === 'radio') UI.toast(`${item.title}: stream unavailable or unsupported codec`, 'bad'); });

  App.register({
    id: 'radio', title: 'Internet Radio', navTitle: 'Radio', subtitle: '50,000+ live stations worldwide', icon: 'radio', group: 'Media',
    async mount(el) {
      root = el;
      el.innerHTML = `<style>.rd-row{display:flex;align-items:center;gap:12px;padding:8px 16px;border-bottom:1px solid var(--border);cursor:pointer}.rd-row:hover{background:var(--hover)}.rd-row.on{background:var(--accent-soft)}
        .rd-logo{position:relative;width:40px;height:40px;border-radius:10px;background:var(--surface-3);display:grid;place-items:center;color:var(--faint);overflow:hidden;flex:none}.rd-logo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#fff}
        .rd-hero{display:flex;flex-direction:column;align-items:center;padding:22px 18px 16px}.rd-art{position:relative;width:150px;height:150px;border-radius:26px;background:linear-gradient(135deg,var(--surface-3),var(--surface-2));display:grid;place-items:center;color:var(--faint);overflow:hidden;box-shadow:0 20px 50px -18px #000}.rd-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#fff}
        .rd-song{margin-top:12px;padding:9px 14px;border-radius:12px;background:var(--surface-2);font-size:13px;text-align:center;max-width:100%}</style>
        <div class="split" style="grid-template-columns:minmax(0,1fr) 340px"><div class="col" style="min-height:0"><div class="toolbar"><div id="rd-tabs"></div><div class="grow"></div><div class="input-icon" style="width:240px">${icon('search')}<input class="input sm" id="rd-q" placeholder="Search stations worldwide…"></div><input class="input sm" id="rd-filter" placeholder="Filter list…" style="width:130px"><button class="btn icon sm" id="rd-more">${icon('more-h')}</button></div><div class="scroll grow" id="rd-list"></div></div>
        <div class="panel-col" id="rd-now" style="border-left:1px solid var(--border)"></div></div>`;
      const st = (await Coll.list('radio.state')); S.favs = st.find((x) => x.id === 'favs')?.items || []; S.recent = st.find((x) => x.id === 'recent')?.items || [];
      if (!S.favs.length) { const old = await api('listRadioStations', '', '').catch(() => []); S.favs = old.filter((o) => o.is_favorite).map((o) => ({ uuid: 'c-' + hash(o.stream_url), name: o.name, url: o.stream_url, tags: o.genre || '', cc: '', country: o.country, codec: o.codec, bitrate: parseInt(o.bitrate) || 0, custom: true })); }
      if (S.country) S.tab = 'country';
      renderTabs(); renderNow();
      el.addEventListener('click', async (e) => {
        const fv = e.target.closest('[data-fav]'); if (fv) { e.stopPropagation(); toggleFav(S.list[+fv.dataset.fav]); return; }
        const row = e.target.closest('.rd-row'); if (row) { play(S.list[+row.dataset.i]); return; }
        const c = e.target.closest('[data-country]'); if (c) { S.country = c.dataset.country; Store.set('radio.country', S.country); load(); return; }
        const t = e.target.closest('[data-tag]'); if (t) { S.tag = t.dataset.tag; load(); return; }
        const lg = e.target.closest('[data-lang]'); if (lg) { S.lang = lg.dataset.lang; load(); return; }
        if (e.target.closest('[data-back]')) { if (S.tab === 'country') S.country = ''; if (S.tab === 'genre') S.tag = ''; if (S.tab === 'lang') S.lang = ''; load(); return; }
        const cc = e.target.closest('[data-c]')?.dataset.c; if (!cc) return;
        if (cc === 'toggle') { Media.current?.kind === 'radio' ? Media.toggle() : play(S.playing); }
        if (cc === 'fav') toggleFav(S.playing);
        if (cc === 'rec') { if (Media.recording) { await Media.stopRecording(S.playing?.name || 'radio'); } else { if (Media.current?.kind !== 'radio') return UI.toast('Start playing a station first', 'warn'); Media.startRecording(); UI.toast('Recording started', 'info'); } renderNow(); }
        if (cc === 'eq') App.modules.music && (App.go('music').then(() => setTimeout(() => $('#view-music [data-c=eq]')?.click(), 200)));
        if (cc === 'home') App.go('browser', { url: S.playing.home });
        if (cc === 'sleep') { const r = e.target.closest('[data-c]').getBoundingClientRect(); UI.menu(r.left, r.bottom, [[0, 'Off'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [90, '90 minutes']].map(([m, l]) => ({ label: l, icon: 'moon', fn: () => Media.sleep(m) }))); }
      });
      $('#rd-q', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') { S.q = e.target.value.trim(); S.tab = 'search'; renderTabs(); load(); } });
      $('#rd-filter', el).oninput = debounce(renderList, 120);
      $('#rd-more', el).onclick = (e) => UI.menuAt(e.currentTarget, [{ label: 'Add stream URL…', icon: 'plus', fn: addCustom }, { label: 'Import M3U / PLS…', icon: 'upload', fn: importM3u }, { label: 'Export favourites (M3U)…', icon: 'download', fn: exportM3u }, '-', { label: Store.get('radio.hideBroken') ? 'Show stations marked broken' : 'Hide stations marked broken', icon: 'filter', fn: () => { Store.set('radio.hideBroken', !Store.get('radio.hideBroken')); load(); } }]);
      load();
    },
    show() { setTimeout(() => S.map?.invalidateSize(), 50); renderNow(); },
  });
})();
