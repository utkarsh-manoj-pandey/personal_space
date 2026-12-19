/* World Monitor — real-time situational awareness from public key-less sources + live Country Intelligence. */
(function () {
  'use strict';
  const S = { mode: 'map', data: {}, layers: {}, map: null, globe: null, feedTab: 'quakes', minMag: 2.5, period: 'day', seen: new Set(), countries: null, wbLatest: {}, sel: null, metric: 'population' };
  const HOTSPOTS = [
    { name: 'Ukraine – Russia', q: 'Ukraine Russia war', lat: 48.6, lon: 35.8 }, { name: 'Gaza / Israel', q: 'Gaza Israel', lat: 31.45, lon: 34.4 },
    { name: 'Red Sea / Yemen', q: 'Red Sea Houthi', lat: 15.3, lon: 42.3 }, { name: 'Iran / Hormuz', q: 'Iran Strait of Hormuz', lat: 26.6, lon: 56.4 },
    { name: 'Sudan', q: 'Sudan RSF war', lat: 15.6, lon: 30.2 }, { name: 'Sahel', q: 'Sahel Mali Burkina Faso Niger', lat: 15, lon: -1 },
    { name: 'DR Congo (East)', q: 'Congo M23 Goma', lat: -1.6, lon: 29.2 }, { name: 'Taiwan Strait', q: 'Taiwan Strait China', lat: 24.3, lon: 119.8 },
    { name: 'South China Sea', q: 'South China Sea', lat: 12.5, lon: 114.5 }, { name: 'Korean Peninsula', q: 'North Korea', lat: 39.2, lon: 126.5 },
    { name: 'Kashmir', q: 'Kashmir LoC', lat: 34.1, lon: 74.8 }, { name: 'Myanmar', q: 'Myanmar junta resistance', lat: 21.5, lon: 96 },
    { name: 'Haiti', q: 'Haiti gangs', lat: 18.6, lon: -72.3 }, { name: 'Venezuela', q: 'Venezuela', lat: 8, lon: -66 },
  ];
  const CHOKEPOINTS = [
    ['Strait of Hormuz', 26.57, 56.25, '~20% of global oil passes through'], ['Bab-el-Mandeb', 12.58, 43.33, 'Red Sea gateway to the Gulf of Aden'], ['Suez Canal', 30.6, 32.33, 'Mediterranean ↔ Red Sea'],
    ['Strait of Malacca', 2.5, 101.2, 'Indian Ocean ↔ South China Sea'], ['Panama Canal', 9.08, -79.68, 'Atlantic ↔ Pacific'], ['Bosporus', 41.12, 29.06, 'Black Sea ↔ Mediterranean'],
    ['Strait of Gibraltar', 35.95, -5.6, 'Atlantic ↔ Mediterranean'], ['Taiwan Strait', 24.4, 119.6, 'Key East Asian shipping lane'], ['Danish Straits', 55.6, 12.7, 'Baltic Sea access'],
    ['Cape of Good Hope', -34.36, 18.47, 'Suez alternative route'], ['English Channel', 50.5, 0.5, 'Busiest shipping lane'], ['Lombok Strait', -8.6, 115.7, 'Malacca alternative for large tankers'],
  ];
  const WIRE = [
    ['BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'], ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'], ['France 24', 'https://www.france24.com/en/rss'],
    ['NPR World', 'https://feeds.npr.org/1004/rss.xml'], ['NYT World', 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml'], ['Sky News', 'https://feeds.skynews.com/feeds/rss/world.xml'],
    ['UN News', 'https://news.un.org/feed/subscribe/en/news/all/rss.xml'], ['ABC (AU)', 'https://www.abc.net.au/news/feed/51120/rss.xml'], ['The Hindu', 'https://www.thehindu.com/news/international/feeder/default.rss'],
  ];
  const WB = {
    population: ['SP.POP.TOTL', 'Population', (v) => fmt.compact(v, 2)], gdp: ['NY.GDP.MKTP.CD', 'GDP (current US$)', (v) => '$' + fmt.compact(v, 2)], gdppc: ['NY.GDP.PCAP.CD', 'GDP per capita', (v) => '$' + fmt.num(v, 0)],
    growth: ['NY.GDP.MKTP.KD.ZG', 'GDP growth', (v) => fmt.pct(v, 1, true)], inflation: ['FP.CPI.TOTL.ZG', 'Inflation (CPI)', (v) => fmt.pct(v, 1)], unemployment: ['SL.UEM.TOTL.ZS', 'Unemployment', (v) => fmt.pct(v, 1)],
    life: ['SP.DYN.LE00.IN', 'Life expectancy', (v) => fmt.num(v, 1) + ' yrs'], military: ['MS.MIL.XPND.GD.ZS', 'Military spend (% GDP)', (v) => fmt.pct(v, 2)], exports: ['NE.EXP.GNFS.ZS', 'Exports (% GDP)', (v) => fmt.pct(v, 1)],
    internet: ['IT.NET.USER.ZS', 'Internet users', (v) => fmt.pct(v, 0)], urban: ['SP.URB.TOTL.IN.ZS', 'Urban population', (v) => fmt.pct(v, 0)], fertility: ['SP.DYN.TFRT.IN', 'Fertility rate', (v) => fmt.num(v, 2)],
    debt: ['GC.DOD.TOTL.GD.ZS', 'Central govt debt (% GDP)', (v) => fmt.pct(v, 0)], fdi: ['BX.KLT.DINV.CD.WD', 'FDI net inflows', (v) => '$' + fmt.compact(v, 1)], current: ['BN.CAB.XOKA.GD.ZS', 'Current account (% GDP)', (v) => fmt.pct(v, 1, true)],
    gini: ['SI.POV.GINI', 'Gini index', (v) => fmt.num(v, 1)], co2: ['EN.GHG.CO2.PC.CE.AR5', 'CO₂ per capita (t)', (v) => fmt.num(v, 2)], electricity: ['EG.ELC.ACCS.ZS', 'Electricity access', (v) => fmt.pct(v, 0)],
  };
  const NEWS_ED = { US: ['en-US', 'US'], GB: ['en-GB', 'GB'], IN: ['en-IN', 'IN'], CA: ['en-CA', 'CA'], AU: ['en-AU', 'AU'], NZ: ['en-NZ', 'NZ'], IE: ['en-IE', 'IE'], ZA: ['en-ZA', 'ZA'], NG: ['en-NG', 'NG'], KE: ['en-KE', 'KE'], SG: ['en-SG', 'SG'], PH: ['en-PH', 'PH'], PK: ['en-PK', 'PK'], MY: ['en-MY', 'MY'], FR: ['fr', 'FR'], BE: ['fr', 'BE'], CH: ['de', 'CH'], DE: ['de', 'DE'], AT: ['de', 'AT'], IT: ['it', 'IT'], ES: ['es', 'ES'], MX: ['es-419', 'MX'], AR: ['es-419', 'AR'], CO: ['es-419', 'CO'], CL: ['es-419', 'CL'], PE: ['es-419', 'PE'], VE: ['es-419', 'VE'], BR: ['pt-BR', 'BR'], PT: ['pt-PT', 'PT'], NL: ['nl', 'NL'], SE: ['sv', 'SE'], NO: ['no', 'NO'], PL: ['pl', 'PL'], CZ: ['cs', 'CZ'], HU: ['hu', 'HU'], RO: ['ro', 'RO'], GR: ['el', 'GR'], TR: ['tr', 'TR'], RU: ['ru', 'RU'], UA: ['uk', 'UA'], IL: ['he', 'IL'], SA: ['ar', 'SA'], AE: ['ar', 'AE'], EG: ['ar', 'EG'], LB: ['ar', 'LB'], JP: ['ja', 'JP'], KR: ['ko', 'KR'], CN: ['zh-CN', 'CN'], TW: ['zh-TW', 'TW'], HK: ['zh-HK', 'HK'], TH: ['th', 'TH'], VN: ['vi', 'VN'], ID: ['id', 'ID'], BD: ['bn', 'BD'] };

  let root, $r;
  const sevColor = (m) => (m >= 7 ? '#dc2626' : m >= 6 ? '#ef4444' : m >= 5 ? '#f97316' : m >= 4 ? '#f59e0b' : m >= 3 ? '#eab308' : '#22c55e');
  const lvlColor = (l) => ({ Red: '#ef4444', Orange: '#f97316', Green: '#22c55e' }[l] || '#94a3b8');
  const tnt = (m) => { const kt = Math.pow(10, 1.5 * m + 4.8) / 4.184e12; return kt >= 1000 ? fmt.num(kt / 1000, 1) + ' Mt TNT' : kt >= 1 ? fmt.num(kt, 1) + ' kt TNT' : fmt.num(kt * 1000, 0) + ' t TNT'; };
  const EONET_IC = { wildfires: ['flame', '#f97316'], severeStorms: ['tornado', '#38bdf8'], volcanoes: ['volcano', '#ef4444'], seaLakeIce: ['waves', '#a5f3fc'], floods: ['droplet', '#3b82f6'], earthquakes: ['activity', '#f59e0b'], landslides: ['mountain', '#a16207'], drought: ['sun', '#eab308'], dustHaze: ['wind', '#d6d3d1'], snow: ['cloud-snow', '#e0f2fe'], tempExtremes: ['thermometer', '#f43f5e'], waterColor: ['droplet', '#14b8a6'], manmade: ['alert', '#a78bfa'] };
  const GD_IC = { EQ: 'activity', TC: 'tornado', FL: 'droplet', VO: 'volcano', DR: 'sun', WF: 'flame' };
  const divIcon = (html, size = 22, cls = '') => L.divIcon({ className: cls, html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
  const badgeIcon = (ic, color, size = 22) => divIcon(`<div style="width:${size}px;height:${size}px;border-radius:50%;display:grid;place-items:center;background:${color}26;border:1.5px solid ${color};color:${color};box-shadow:0 0 12px ${color}55">${icon(ic, '', size - 9)}</div>`, size);
  const openUrl = (u) => App.go('browser', { url: u });

  // ================================================================ layout
  function layout(el) {
    el.innerHTML = `<style>
      .wm{display:grid;grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);height:100%;min-height:0}.wm>*{min-width:0}
      .wm-top{display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--border);background:var(--surface);flex-wrap:wrap}
      .wm-stat{display:flex;flex-direction:column;line-height:1.15;padding:0 12px;border-left:1px solid var(--border)}.wm-stat b{font:600 15px var(--font-mono)}.wm-stat span{font-size:10.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
      .wm-body{display:grid;grid-template-columns:330px minmax(0,1fr) 380px;min-height:0}.wm-body>*{min-width:0}
      .wm-left,.wm-right{display:flex;flex-direction:column;min-height:0;background:var(--surface);overflow:hidden}.wm-left{border-right:1px solid var(--border)}.wm-right{border-left:1px solid var(--border)}
      .wm-center{position:relative;min-width:0;min-height:0}#wm-map,#wm-globe{position:absolute;inset:0}
      .wm-legend{position:absolute;left:12px;top:12px;z-index:500;padding:8px 10px;border-radius:12px;font-size:11.5px;display:flex;flex-direction:column;gap:4px}
      .wm-float{position:absolute;right:12px;top:12px;z-index:500;display:flex;gap:6px}
      .layer-row{display:flex;align-items:center;gap:9px;padding:5px var(--pad);font-size:12.5px}.layer-row .cnt{margin-left:auto;font:500 11px var(--font-mono);color:var(--muted)}
      .feed{flex:1;overflow-y:auto;min-height:0}.fi{display:flex;gap:10px;padding:9px 14px;border-bottom:1px solid var(--border);cursor:pointer;font-size:12.5px}.fi:hover{background:var(--hover)}
      .mag{min-width:38px;height:24px;border-radius:7px;display:grid;place-items:center;font:700 12px var(--font-mono);color:#0b0b0b}
      .wm-ticker{min-width:0;overflow:hidden;border-top:1px solid var(--border);background:var(--surface);height:38px;display:flex;align-items:center}
      .tk{display:inline-flex;gap:8px;align-items:baseline;font-size:12.5px}.tk b{font-weight:600}.tk .mono{font-size:12px}
      .tv-frame{position:relative;aspect-ratio:16/9;background:#000;border-bottom:1px solid var(--border)}.tv-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
      .wire-i{padding:9px 14px;border-bottom:1px solid var(--border);cursor:pointer}.wire-i:hover{background:var(--hover)}.wire-i.new{animation:flashNew 2.5s ease}
      @keyframes flashNew{0%{background:var(--accent-soft)}100%{background:transparent}}
      .hs{display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--border);cursor:pointer;font-size:12.5px}.hs:hover{background:var(--hover)}
      .heat{width:46px;height:6px;border-radius:6px;background:var(--surface-3);overflow:hidden}.heat i{display:block;height:100%;background:linear-gradient(90deg,#f59e0b,#ef4444)}
      .wm-countries{display:grid;grid-template-columns:340px minmax(0,1fr);min-height:0;height:100%}.wm-countries>*{min-width:0}
      .cl-row{display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--border);cursor:pointer;font-size:12.75px}.cl-row:hover{background:var(--hover)}.cl-row.on{background:var(--accent-soft)}
      .dossier{overflow-y:auto;padding:22px 26px 40px}.fact{padding:12px 14px;border-radius:12px;background:var(--surface-2);border:1px solid var(--border);min-width:0}.fact .l{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}.fact .v{font-size:15px;font-weight:600;margin-top:3px;overflow-wrap:anywhere}.fact .s{font-size:11.5px;color:var(--muted)}
      .ind{padding:12px 14px;border-radius:12px;background:var(--surface-2);border:1px solid var(--border)}.ind .v{font:650 18px var(--font-sans);margin:2px 0 4px}
      .globe-tip{position:absolute;pointer-events:none;z-index:10;background:var(--surface-2);border:1px solid var(--border-strong);border-radius:10px;padding:8px 10px;font-size:12px;box-shadow:var(--shadow-lg);max-width:280px}
    </style>
    <div class="wm">
      <div class="wm-top">
        <div class="row" style="gap:10px"><span class="live-dot"></span><b>LIVE</b><span class="mono faint" id="wm-utc"></span></div>
        <div class="wm-stat" data-tip="Composite of M5+ quakes, orange/red alerts, internet outages and geomagnetic activity"><b id="st-idx">—</b><span>Activity</span></div>
        <div class="wm-stat"><b id="st-q">—</b><span>Quakes 24h</span></div><div class="wm-stat"><b id="st-a">—</b><span>Alerts</span></div>
        <div class="wm-stat"><b id="st-o">—</b><span>Outages</span></div><div class="wm-stat"><b id="st-kp">—</b><span>Kp index</span></div><div class="wm-stat"><b id="st-kev">—</b><span>New KEVs 7d</span></div>
        <div class="grow"></div><span class="faint" id="wm-upd" style="font-size:11.5px"></span>
        <div id="wm-mode"></div><button class="btn icon sm" id="wm-refresh" data-tip="Refresh all" data-tip-pos="bottom">${icon('refresh')}</button>
      </div>
      <div class="wm-body" id="wm-live">
        <aside class="wm-left">
          <div class="card-h"><div class="title">${icon('layers')}Layers</div><select class="select sm" id="wm-base" style="width:150px"></select></div>
          <div id="wm-layers" style="padding:6px 0;border-bottom:1px solid var(--border)"></div>
          <div class="tabs" id="wm-tabs" style="padding:0 6px"></div>
          <div id="wm-feedbar" style="padding:8px 14px;border-bottom:1px solid var(--border);display:flex;gap:6px;align-items:center;flex-wrap:wrap"></div>
          <div class="feed" id="wm-feed"></div>
        </aside>
        <div class="wm-center"><div id="wm-map"></div><div id="wm-globe" class="hidden"></div>
          <div class="wm-legend glass" id="wm-legend"></div>
          <div class="wm-float"><button class="btn sm glass" id="wm-fit">${icon('globe')}World</button><button class="btn sm glass" id="wm-iss">${icon('satellite')}Follow ISS</button></div></div>
        <aside class="wm-right">
          <div class="card-h"><div class="title">${icon('tv')}Live TV</div><div class="row"><select class="select sm" id="wm-ch" style="width:170px"></select><button class="btn icon sm ghost" id="wm-tv-full" data-tip="Open in News › Live TV">${icon('maximize')}</button></div></div>
          <div class="tv-frame" id="wm-tv"></div>
          <div class="tabs" id="wm-rtabs" style="padding:0 6px"><button data-t="wire" class="on">${icon('rss')}News wire</button><button data-t="hot">${icon('target')}Hotspots</button><button data-t="space">${icon('sun')}Space</button></div>
          <div class="feed" id="wm-right"></div>
        </aside>
      </div>
      <div class="wm-countries hidden" id="wm-cview"></div>
      <div class="wm-ticker"><div class="row" style="padding:0 12px;gap:6px;border-right:1px solid var(--border);height:100%;flex:none">${icon('trending-up', 'accent')}<b style="font-size:12px">Markets</b></div><div class="ticker grow" id="wm-ticker"><div class="ticker-track"><span class="faint">Loading markets…</span></div></div></div>
    </div>`;
  }

  // ================================================================ map
  const LAYER_DEFS = [
    ['quakes', 'Earthquakes (USGS)', 'activity', '#f59e0b'], ['disasters', 'Disaster alerts (GDACS)', 'alert', '#ef4444'], ['eonet', 'Natural events (NASA EONET)', 'flame', '#f97316'],
    ['outages', 'Internet outages (IODA)', 'wifi-off', '#a78bfa'], ['hotspots', 'Watchlist hotspots', 'target', '#ec4899'], ['iss', 'ISS position & track', 'satellite', '#38bdf8'],
    ['cables', 'Submarine cables', 'link', '#14b8a6'], ['chokepoints', 'Maritime chokepoints', 'ship', '#eab308'], ['flights', 'Live air traffic (OpenSky)', 'plane', '#e2e8f0'], ['terminator', 'Day / night', 'moon', '#94a3b8'],
  ];
  function initMap() {
    const map = (S.map = GeoKit.createMap($('#wm-map', root), { center: [22, 20], zoom: 2.5, base: Store.get('maps.base') === 'dark' ? 'dark' : 'dark' }));
    const sel = $('#wm-base', root); sel.innerHTML = Object.entries(GeoKit.BASES).map(([k, b]) => `<option value="${k}">${esc(b.name)}</option>`).join(''); sel.value = map.currentBase(); sel.onchange = () => map.setBase(sel.value);
    LAYER_DEFS.forEach(([k]) => (S.layers[k] = L.layerGroup()));
    S.layers.terminator = GeoKit.terminatorLayer();
    const st = Store.get('wm.layers');
    LAYER_DEFS.forEach(([k]) => { if (st[k] ?? ['quakes', 'disasters', 'eonet', 'iss', 'hotspots', 'terminator', 'outages'].includes(k)) S.layers[k].addTo(map); });
    renderLayerList();
    map.on('moveend', debounce(() => { if (map.hasLayer(S.layers.flights)) loadFlights(); }, 600));
    setInterval(() => S.layers.terminator.refresh(), 60000);
  }
  function renderLayerList() {
    const st = Store.get('wm.layers');
    $('#wm-layers', root).innerHTML = LAYER_DEFS.map(([k, name, ic, col]) => `<label class="layer-row"><span class="switch"><input type="checkbox" data-layer="${k}" ${S.map.hasLayer(S.layers[k]) ? 'checked' : ''}><i></i></span><span style="color:${col}">${icon(ic)}</span><span>${esc(name)}</span><span class="cnt" id="lc-${k}"></span></label>`).join('');
    $$('#wm-layers [data-layer]', root).forEach((c) => (c.onchange = () => {
      const k = c.dataset.layer; const lay = S.layers[k];
      if (c.checked) { lay.addTo(S.map); if (k === 'flights') loadFlights(); if (k === 'cables') loadCables(); } else S.map.removeLayer(lay);
      Store.set('wm.layers', { ...st, ...Store.get('wm.layers'), [k]: c.checked }); if (S.globe) S.globe.refresh();
    }));
  }
  const setCount = (k, n) => { const e = $('#lc-' + k, root); if (e) e.textContent = n == null ? '' : n; };

  function drawQuakes() {
    const L0 = S.layers.quakes; L0.clearLayers(); const qs = S.data.quakes || [];
    qs.forEach((q) => {
      const age = (Date.now() - q.time) / 3600000;
      const m = L.circleMarker([q.lat, q.lon], { radius: Math.max(3, Math.pow(q.mag, 1.6)), color: sevColor(q.mag), weight: 1.2, fillColor: sevColor(q.mag), fillOpacity: age < 1 ? 0.75 : age < 6 ? 0.5 : 0.28 });
      m.bindPopup(() => `<b>M${q.mag.toFixed(1)} — ${esc(q.place)}</b><div class="faint">${fmt.dt(q.time)} · ${fmt.ago(q.time)}</div><div class="kv" style="margin-top:6px"><span>Depth</span><span>${q.depth.toFixed(1)} km</span><span>Energy</span><span>${tnt(q.mag)}</span>${q.felt ? `<span>Felt reports</span><span>${q.felt}</span>` : ''}${q.alert ? `<span>PAGER</span><span style="color:${q.alert}">${q.alert}</span>` : ''}<span>Tsunami flag</span><span>${q.tsunami ? '<b class="bad">Yes</b>' : 'No'}</span></div><a href="#" onclick="App.go('browser',{url:'${q.url}'});return false">USGS event page →</a>`);
      m.qid = q.id; L0.addLayer(m);
      if (age < 1 && q.mag >= 4.5) L0.addLayer(L.marker([q.lat, q.lon], { interactive: false, icon: divIcon(`<div class="pulse-marker" style="width:12px;height:12px;color:${sevColor(q.mag)}"></div>`, 12) }));
    });
    setCount('quakes', qs.length);
  }
  function drawDisasters() {
    const L0 = S.layers.disasters; L0.clearLayers(); const ev = (S.data.gdacs || []).filter((e) => e.current || new Date(e.to) > Date.now() - 7 * 86400000);
    ev.forEach((e) => { const m = L.marker([e.lat, e.lon], { icon: badgeIcon(GD_IC[e.type] || 'alert', lvlColor(e.level), e.level === 'Red' ? 28 : e.level === 'Orange' ? 24 : 20), zIndexOffset: e.level === 'Red' ? 900 : 500 }); m.bindPopup(`<b>${esc(e.typeName)} — ${e.level} alert</b><div>${esc(e.name)}</div><div class="faint">${esc(e.country)}</div><div style="margin-top:4px">${esc(e.severity)}</div><div class="faint">${fmt.date(e.from)} → ${fmt.date(e.to)}</div><a href="#" onclick="App.go('browser',{url:'${e.url}'});return false">GDACS report →</a>`); L0.addLayer(m); });
    setCount('disasters', ev.length);
  }
  function drawEonet() {
    const L0 = S.layers.eonet; L0.clearLayers(); const ev = S.data.eonet || [];
    ev.forEach((e) => { const [ic, col] = EONET_IC[e.catId] || ['alert', '#a78bfa']; if (e.track && e.track.length > 1) L0.addLayer(L.polyline(e.track, { color: col, weight: 1.5, dashArray: '4 4', opacity: .7 })); const m = L.marker([e.lat, e.lon], { icon: badgeIcon(ic, col, 18) }); m.bindPopup(`<b>${esc(e.title)}</b><div class="faint">${esc(e.cat)} · ${fmt.dt(e.date)}</div>${e.mag ? `<div>${e.mag} ${esc(e.magUnit || '')}</div>` : ''}${e.source ? `<a href="#" onclick="App.go('browser',{url:'${e.source}'});return false">Source →</a>` : ''}`); L0.addLayer(m); });
    setCount('eonet', ev.length);
  }
  function drawOutages() {
    const L0 = S.layers.outages; L0.clearLayers(); const out = S.data.outages || []; if (!out.length) { setCount('outages', 0); return; }
    const max = Math.log10(Math.max(...out.map((o) => o.score)) + 1);
    out.forEach((o) => { const f = GeoKit.byA2[o.code]; if (!f) return; const t = Math.log10(o.score + 1) / max; L0.addLayer(L.geoJSON(f, { style: { color: '#a78bfa', weight: 1, fillColor: '#8b5cf6', fillOpacity: 0.15 + t * 0.45 } }).bindPopup(`<b>${esc(o.name)}</b><div>Internet disruption signals (24h)</div><div class="kv" style="margin-top:6px"><span>Events</span><span>${o.events}</span><span>Score</span><span>${fmt.compact(o.score)}</span><span>Signals</span><span>${esc(o.methods.map((m) => m.split('.')[0]).join(', '))}</span></div><div class="faint" style="margin-top:4px">Source: IODA (Georgia Tech)</div>`)); });
    setCount('outages', out.length);
  }
  function drawHotspots() {
    const L0 = S.layers.hotspots; L0.clearLayers(); const hs = S.data.hotspots || [];
    hs.forEach((h) => { const n = h.count24 || 0; const sz = 16 + Math.min(20, n * 1.2); const m = L.marker([h.lat, h.lon], { icon: divIcon(`<div style="width:${sz}px;height:${sz}px;border-radius:50%;background:radial-gradient(circle,#ec489988,#ec489911 70%);border:1.5px solid #ec4899;display:grid;place-items:center;font:700 10px var(--font-mono);color:#fff">${n >= 100 ? '99+' : n || ''}</div>`, sz) }); m.bindTooltip(`<b>${esc(h.name)}</b> · ${n} headlines (24h)`, { direction: 'top' }); m.on('click', () => openHotspot(h)); L0.addLayer(m); });
    setCount('hotspots', hs.length);
  }
  function drawIss() {
    const L0 = S.layers.iss; L0.clearLayers(); const p = S.data.iss; if (!p) return;
    if (S.data.issTrack) { const segs = []; let seg = []; S.data.issTrack.forEach((t, i, a) => { if (i && Math.abs(t.lon - a[i - 1].lon) > 180) { segs.push(seg); seg = []; } seg.push([t.lat, t.lon]); }); segs.push(seg); segs.forEach((s) => L0.addLayer(L.polyline(s, { color: '#38bdf8', weight: 1.4, opacity: .6, dashArray: '2 5' }))); }
    L0.addLayer(L.circle([p.lat, p.lon], { radius: (p.footprint || 4500) * 500, color: '#38bdf8', weight: 1, fillOpacity: 0.05, interactive: false }));
    L0.addLayer(L.marker([p.lat, p.lon], { icon: divIcon(`<div style="width:30px;height:30px;border-radius:50%;background:#0ea5e933;border:2px solid #38bdf8;display:grid;place-items:center;color:#7dd3fc;box-shadow:0 0 18px #38bdf8">${icon('satellite', '', 16)}</div>`, 30), zIndexOffset: 1000 })
      .bindPopup(`<b>International Space Station</b><div class="kv" style="margin-top:6px"><span>Position</span><span>${fmt.coord(p.lat, p.lon, 2)}</span><span>Altitude</span><span>${fmt.num(p.alt, 1)} km</span><span>Velocity</span><span>${fmt.num(p.vel, 0)} km/h</span><span>Visibility</span><span>${esc(p.vis || '—')}</span><span>Over</span><span>${esc(GeoKit.countryAt(p.lat, p.lon)?.n || 'Ocean')}</span></div>`));
    if (S.followIss) S.map.panTo([p.lat, p.lon], { animate: true });
  }
  function drawChokepoints() { const L0 = S.layers.chokepoints; L0.clearLayers(); CHOKEPOINTS.forEach(([n, la, lo, d]) => L0.addLayer(L.marker([la, lo], { icon: badgeIcon('ship', '#eab308', 20) }).bindPopup(`<b>${esc(n)}</b><div class="faint">${esc(d)}</div>`))); setCount('chokepoints', CHOKEPOINTS.length); }
  async function loadCables() {
    if (S.cablesLoaded) return; S.cablesLoaded = true;
    try { const j = await Net.json('https://www.submarinecablemap.com/api/v3/cable/cable-geo.json', { ttl: 86400 * 7, timeout: 30000 }); L.geoJSON(j, { style: (f) => ({ color: f.properties.color || '#14b8a6', weight: 1.2, opacity: .65 }), onEachFeature: (f, l) => l.bindTooltip(esc(f.properties.name), { sticky: true }) }).addTo(S.layers.cables); setCount('cables', j.features.length); }
    catch (e) { S.cablesLoaded = false; UI.toast('Cable map unavailable: ' + e.message, 'warn'); }
  }
  async function loadFlights() {
    if (!S.map.hasLayer(S.layers.flights)) return;
    const z = S.map.getZoom(); if (z < 5) { S.layers.flights.clearLayers(); setCount('flights', 'zoom ≥5'); return; }
    const b = S.map.getBounds();
    try {
      const j = await Net.json(`https://opensky-network.org/api/states/all?lamin=${b.getSouth().toFixed(2)}&lomin=${b.getWest().toFixed(2)}&lamax=${b.getNorth().toFixed(2)}&lomax=${b.getEast().toFixed(2)}`, { timeout: 15000 });
      S.layers.flights.clearLayers(); const st = (j.states || []).filter((s) => s[5] != null && s[6] != null).slice(0, 600);
      st.forEach((s) => { const hdg = s[10] || 0; S.layers.flights.addLayer(L.marker([s[6], s[5]], { icon: divIcon(`<div style="transform:rotate(${hdg - 45}deg);color:${s[8] ? '#64748b' : '#e2e8f0'}">${icon('plane', '', 14)}</div>`, 14) }).bindPopup(`<b>${esc((s[1] || '').trim() || s[0])}</b><div class="faint">${esc(s[2])}</div><div class="kv" style="margin-top:6px"><span>Altitude</span><span>${s[7] ? fmt.num(s[7], 0) + ' m' : 'ground'}</span><span>Speed</span><span>${s[9] ? fmt.num(s[9] * 3.6, 0) + ' km/h' : '—'}</span><span>Heading</span><span>${Math.round(hdg)}° ${fmt.bearing(hdg)}</span><span>Squawk</span><span>${esc(s[14] || '—')}</span></div>`)); });
      setCount('flights', st.length);
    } catch (e) { setCount('flights', 'n/a'); }
  }

  // ================================================================ data
  async function loadAll(force = false) {
    $('#wm-refresh', root).innerHTML = `<span class="spinner"></span>`;
    const tasks = {
      quakes: () => Feeds.quakes(S.period, S.minMag), gdacs: () => Feeds.gdacs(), eonet: () => Feeds.eonet(), outages: () => Feeds.outages(), space: () => Feeds.space(), kev: () => Feeds.kev(), iss: () => Feeds.iss(), issTrack: () => Feeds.issTrack(),
    };
    await Promise.all(Object.entries(tasks).map(async ([k, fn]) => { try { S.data[k] = await fn(); } catch (e) { console.warn('wm', k, e.message); S.data[k + 'Err'] = e.message; } }));
    detectNew();
    drawQuakes(); drawDisasters(); drawEonet(); drawOutages(); drawIss(); drawChokepoints();
    renderStats(); renderFeed(); renderRight();
    if (S.globe) S.globe.refresh();
    $('#wm-upd', root).textContent = 'Updated ' + fmt.time(new Date(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    $('#wm-refresh', root).innerHTML = icon('refresh');
    loadHotspots(); loadWire(); loadMarkets();
  }
  function detectNew() {
    const qs = S.data.quakes || []; const first = !S.seen.size;
    qs.forEach((q) => { if (!S.seen.has(q.id)) { if (!first && q.mag >= 6) App.notify(`M${q.mag.toFixed(1)} earthquake`, q.place, { type: 'warn', sound: true }); S.seen.add(q.id); } });
  }
  function renderStats() {
    const q = S.data.quakes || []; const big = q.filter((x) => x.mag >= 5).length;
    const al = (S.data.gdacs || []).filter((e) => e.level !== 'Green' && (e.current || new Date(e.to) > Date.now() - 3 * 86400000)).length;
    const out = (S.data.outages || []).length; const kp = S.data.space?.kp;
    $('#st-q', root).textContent = S.period === 'day' ? q.length : (q.filter((x) => Date.now() - x.time < 86400000).length);
    $('#st-a', root).textContent = al; $('#st-o', root).textContent = out; $('#st-kp', root).textContent = kp != null ? kp.toFixed(1) : '—'; $('#st-kev', root).textContent = S.data.kev?.last7 ?? '—';
    const idx = Math.min(100, Math.round(big * 6 + al * 5 + Math.min(out, 15) * 2 + Math.max(0, (kp || 0) - 3) * 8));
    const lvl = idx >= 70 ? ['High', 'var(--bad)'] : idx >= 40 ? ['Elevated', 'var(--warn)'] : ['Normal', 'var(--ok)'];
    $('#st-idx', root).innerHTML = `<span style="color:${lvl[1]}">${idx} · ${lvl[0]}</span>`;
    $('#wm-legend', root).innerHTML = `<div class="eyebrow">Earthquake magnitude</div><div class="row" style="gap:8px">${[[2.5, '2.5+'], [4, '4+'], [5, '5+'], [6, '6+'], [7, '7+']].map(([m, l]) => `<span class="row gap-xs"><i style="width:${4 + m * 1.4}px;height:${4 + m * 1.4}px;border-radius:50%;background:${sevColor(m)}"></i>${l}</span>`).join('')}</div><div class="eyebrow" style="margin-top:4px">GDACS alert</div><div class="row" style="gap:10px">${['Red', 'Orange', 'Green'].map((l) => `<span class="row gap-xs"><i style="width:9px;height:9px;border-radius:50%;background:${lvlColor(l)}"></i>${l}</span>`).join('')}</div>`;
  }

  // ---------------------------------------------------------------- left feed
  const TABS = [['quakes', 'Quakes', 'activity'], ['disasters', 'Alerts', 'alert'], ['eonet', 'Natural', 'flame'], ['outages', 'Net', 'wifi-off'], ['cyber', 'Cyber', 'bug']];
  function renderFeed() {
    $('#wm-tabs', root).innerHTML = TABS.map(([k, l, ic]) => `<button data-t="${k}" class="${S.feedTab === k ? 'on' : ''}">${icon(ic)}${l}</button>`).join('');
    const bar = $('#wm-feedbar', root), f = $('#wm-feed', root); bar.innerHTML = ''; bar.style.display = '';
    const t = S.feedTab;
    if (t === 'quakes') {
      const qs = S.data.quakes || [];
      bar.appendChild(UI.seg([[2.5, 'M2.5+'], [4.5, 'M4.5+']], S.minMag, (v) => { S.minMag = +v; reloadQuakes(); }, 'sm'));
      bar.appendChild(UI.seg([['day', '24h'], ['week', '7d']], S.period, (v) => { S.period = v; reloadQuakes(); }, 'sm'));
      const mx = qs.reduce((a, b) => (b.mag > (a?.mag || 0) ? b : a), null);
      bar.insertAdjacentHTML('beforeend', `<span class="faint" style="font-size:11.5px;margin-left:auto">${qs.length} events${mx ? ' · max M' + mx.mag.toFixed(1) : ''}</span>`);
      f.innerHTML = qs.length ? qs.slice(0, 250).map((q) => `<div class="fi" data-ll="${q.lat},${q.lon}" data-q="${q.id}"><div class="mag" style="background:${sevColor(q.mag)}">${q.mag.toFixed(1)}</div><div class="grow" style="min-width:0"><div class="truncate" style="font-weight:520">${esc(q.place)}</div><div class="faint" style="font-size:11.5px">${fmt.ago(q.time)} · ${q.depth.toFixed(0)} km deep${q.tsunami ? ' · <span class="bad">tsunami flag</span>' : ''}${q.felt ? ` · felt by ${q.felt}` : ''}</div></div></div>`).join('') : UI.empty('activity', S.data.quakesErr ? 'Feed unavailable' : 'No events', esc(S.data.quakesErr || ''));
    } else if (t === 'disasters') {
      const ev = S.data.gdacs || [];
      bar.innerHTML = `<span class="faint" style="font-size:11.5px">Global Disaster Alert & Coordination System · last 21 days</span>`;
      f.innerHTML = ev.length ? ev.slice(0, 150).map((e) => `<div class="fi" data-ll="${e.lat},${e.lon}"><div style="color:${lvlColor(e.level)}">${icon(GD_IC[e.type] || 'alert', '', 20)}</div><div class="grow" style="min-width:0"><div class="row" style="gap:6px"><span class="badge" style="background:${lvlColor(e.level)}22;color:${lvlColor(e.level)}">${e.level}</span><b class="truncate" style="font-weight:560">${esc(e.typeName)}</b>${e.current ? '<span class="badge info">ongoing</span>' : ''}</div><div class="truncate">${esc(e.country || e.name)}</div><div class="faint clamp2" style="font-size:11.5px">${esc(e.severity)} · ${fmt.date(e.from)} – ${fmt.date(e.to)}</div></div></div>`).join('') : UI.empty('alert', 'No alerts', esc(S.data.gdacsErr || ''));
    } else if (t === 'eonet') {
      const ev = S.data.eonet || []; const cats = {}; ev.forEach((e) => (cats[e.cat] = (cats[e.cat] || 0) + 1));
      bar.innerHTML = Object.entries(cats).map(([c, n]) => `<span class="chip" style="height:22px;font-size:11px">${esc(c)} <b>${n}</b></span>`).join('');
      f.innerHTML = ev.length ? ev.slice().sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 200).map((e) => { const [ic, col] = EONET_IC[e.catId] || ['alert', '#a78bfa']; return `<div class="fi" data-ll="${e.lat},${e.lon}"><div style="color:${col}">${icon(ic, '', 18)}</div><div class="grow" style="min-width:0"><div class="truncate">${esc(e.title)}</div><div class="faint" style="font-size:11.5px">${esc(e.cat)} · ${fmt.ago(e.date)}${e.mag ? ` · ${e.mag} ${esc(e.magUnit || '')}` : ''}</div></div></div>`; }).join('') : UI.empty('flame', 'No open events', esc(S.data.eonetErr || ''));
    } else if (t === 'outages') {
      const out = S.data.outages || []; const max = Math.max(1, ...out.map((o) => Math.log10(o.score + 1)));
      bar.innerHTML = `<span class="faint" style="font-size:11.5px">Country-level connectivity disruptions, last 24h (BGP, active probing, telescope)</span>`;
      f.innerHTML = out.length ? out.map((o) => `<div class="fi" data-cc="${o.code}">${UI.flag(o.code)}<div class="grow" style="min-width:0"><div class="row between"><b style="font-weight:560">${esc(o.name)}</b><span class="faint mono" style="font-size:11px">${o.events} evt</span></div><div class="progress" style="height:5px;margin-top:5px"><i style="width:${(Math.log10(o.score + 1) / max * 100).toFixed(0)}%;background:#8b5cf6"></i></div></div></div>`).join('') : UI.empty('wifi', 'No significant outages', esc(S.data.outagesErr || ''));
    } else if (t === 'cyber') {
      const k = S.data.kev;
      bar.innerHTML = k ? `<span class="faint" style="font-size:11.5px">CISA Known Exploited Vulnerabilities · catalog v${esc(k.catalogVersion)} · ${fmt.num(k.total)} total · <b class="warn">${k.last7}</b> added in 7d</span>` : '';
      f.innerHTML = k ? k.items.map((v) => `<div class="fi" data-url="https://nvd.nist.gov/vuln/detail/${v.cve}"><div style="color:${v.ransomware ? 'var(--bad)' : 'var(--warn)'}">${icon('bug', '', 18)}</div><div class="grow" style="min-width:0"><div class="row" style="gap:6px"><b class="mono" style="font-size:12px">${esc(v.cve)}</b>${v.ransomware ? '<span class="badge bad">ransomware</span>' : ''}<span class="faint" style="margin-left:auto;font-size:11px">${fmt.date(v.added)}</span></div><div class="truncate" style="font-weight:520">${esc(v.vendor)} ${esc(v.product)}</div><div class="faint clamp2" style="font-size:11.5px">${esc(v.desc)}</div></div></div>`).join('') : UI.empty('bug', 'Feed unavailable', esc(S.data.kevErr || ''));
    }
  }
  async function reloadQuakes() { try { S.data.quakes = await Feeds.quakes(S.period, S.minMag); } catch (e) { S.data.quakesErr = e.message; } drawQuakes(); renderFeed(); renderStats(); if (S.globe) S.globe.refresh(); }

  // ---------------------------------------------------------------- right column
  function renderRight() {
    const t = S.rtab || 'wire'; const el = $('#wm-right', root);
    $$('#wm-rtabs button', root).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    if (t === 'wire') { renderWire(); return; }
    if (t === 'hot') { renderHotspots(); return; }
    const s = S.data.space || {};
    el.innerHTML = `<div class="card-b" style="display:flex;flex-direction:column;gap:14px">
      <div class="row between">${Charts.gauge(s.kp ?? 0, { min: 0, max: 9, size: 110, label: s.kp != null ? s.kp.toFixed(1) : '—', sub: 'Kp index', stops: [{ v: 3.9, c: 'var(--ok)' }, { v: 4.9, c: 'var(--warn)' }, { v: 9, c: 'var(--bad)' }] })}
      <div class="kv" style="flex:1;margin-left:10px"><span>Solar wind</span><span>${s.windSpeed ? Math.round(s.windSpeed) + ' km/s' : '—'}</span><span>Density</span><span>${s.density ? s.density.toFixed(1) + ' p/cm³' : '—'}</span><span>X-ray flux</span><span>${esc(s.flareClass || '—')}</span><span>Flare prob. M/X</span><span>${s.prob?.minorFlare ?? '—'}% / ${s.prob?.majorFlare ?? '—'}%</span></div></div>
      <div class="row" style="gap:6px">${['R', 'S', 'G'].map((k) => { const v = s.scales?.[k] ?? 0; return `<div class="fact grow" style="text-align:center"><div class="l">${{ R: 'Radio blackout', S: 'Solar radiation', G: 'Geomagnetic storm' }[k]}</div><div class="v" style="color:${v >= 3 ? 'var(--bad)' : v >= 1 ? 'var(--warn)' : 'var(--ok)'}">${k}${v}</div></div>`; }).join('')}</div>
      <div><div class="eyebrow" style="margin-bottom:6px">Planetary Kp — last 3 days (3-hourly)</div><div class="row" style="align-items:flex-end;gap:2px;height:60px">${(s.kpSeries || []).map((r) => `<div title="${esc(r.t)} · Kp ${r.kp}" style="flex:1;height:${Math.max(4, r.kp / 9 * 100)}%;border-radius:2px;background:${r.kp >= 5 ? 'var(--bad)' : r.kp >= 4 ? 'var(--warn)' : 'var(--ok)'}"></div>`).join('')}</div></div>
      <div><div class="eyebrow" style="margin-bottom:6px">Solar wind speed — last 2 h</div>${Charts.spark(s.windSeries || [], { w: 330, h: 50, color: 'var(--warn)' })}</div>
      <div><div class="eyebrow" style="margin-bottom:6px">NOAA SWPC alerts</div>${(s.alerts || []).map((a) => `<div style="padding:7px 0;border-bottom:1px solid var(--border);font-size:12px"><div>${esc(a.msg)}</div><div class="faint" style="font-size:11px">${fmt.dt(a.t + 'Z')}</div></div>`).join('') || '<span class="faint">No recent alerts</span>'}</div></div>`;
  }
  async function loadWire() {
    const res = await Promise.allSettled(WIRE.map(([n, u]) => Net.rss(u, { ttl: 300, name: n })));
    const items = []; res.forEach((r, i) => { if (r.status === 'fulfilled') r.value.items.slice(0, 25).forEach((it) => items.push({ ...it, source: WIRE[i][0] })); });
    const seen = new Set(); const prev = new Set((S.data.wire || []).map((x) => x.link));
    S.data.wire = items.filter((x) => x.date && !seen.has(x.title) && seen.add(x.title)).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 120);
    S.data.wire.forEach((x) => (x.isNew = prev.size && !prev.has(x.link)));
    if ((S.rtab || 'wire') === 'wire') renderWire();
  }
  function renderWire() {
    const el = $('#wm-right', root); const w = S.data.wire;
    if (!w) { el.innerHTML = UI.skel(8, 46); return; }
    el.innerHTML = w.map((a, i) => `<div class="wire-i ${a.isNew ? 'new' : ''}" data-i="${i}"><div class="row" style="gap:6px;font-size:11px"><b class="accent">${esc(a.source)}</b><span class="faint">${fmt.ago(a.date)}</span></div><div style="font-size:12.75px;line-height:1.4;margin-top:2px">${esc(a.title)}</div></div>`).join('');
  }
  async function loadHotspots() {
    const saved = await Coll.list('wm.hotspots'); const list = saved.length ? saved : HOTSPOTS;
    const res = await Promise.allSettled(list.map((h) => Net.googleNews(h.q + ' when:1d', { ttl: 1200 })));
    S.data.hotspots = list.map((h, i) => { const items = res[i].status === 'fulfilled' ? res[i].value.items : []; const recent = items.filter((x) => x.date && Date.now() - new Date(x.date) < 86400000); return { ...h, items, count24: recent.length, latest: items[0] }; }).sort((a, b) => b.count24 - a.count24);
    drawHotspots(); if (S.rtab === 'hot') renderHotspots();
  }
  function renderHotspots() {
    const el = $('#wm-right', root); const hs = S.data.hotspots;
    if (!hs) { el.innerHTML = UI.skel(8, 40); return; }
    const max = Math.max(1, ...hs.map((h) => h.count24));
    el.innerHTML = `<div class="row between" style="padding:8px 14px;border-bottom:1px solid var(--border)"><span class="faint" style="font-size:11.5px">Headline volume over the last 24h per watch area</span><button class="btn sm" id="hs-edit">${icon('edit')}Edit</button></div>` + hs.map((h, i) => `<div class="hs" data-h="${i}"><div class="grow" style="min-width:0"><div class="row between"><b style="font-weight:560">${esc(h.name)}</b><span class="mono faint" style="font-size:11px">${h.count24}</span></div><div class="faint truncate" style="font-size:11.5px">${h.latest ? esc(h.latest.title) : 'No recent headlines'}</div></div><div class="heat"><i style="width:${(h.count24 / max * 100).toFixed(0)}%"></i></div></div>`).join('');
    $('#hs-edit', el).onclick = editHotspots;
  }
  function openHotspot(h) {
    S.map.flyTo([h.lat, h.lon], 5, { duration: 1 });
    UI.modal({ title: h.name, icon: 'target', size: 'wide', body: `<div class="faint" style="margin-bottom:8px">Google News · query “${esc(h.q)}” · ${h.count24} headlines in 24h</div><div class="list card">${(h.items || []).slice(0, 25).map((a) => `<a class="li" href="#" data-l="${attr(a.link)}" data-t="${attr(a.title)}"><div class="grow"><div style="color:var(--text)">${esc(a.title)}</div><div class="sub">${esc(a.source)} · ${a.date ? fmt.ago(a.date) : ''}</div></div>${icon('chevron-right', 'faint')}</a>`).join('')}</div>` })
      .body.addEventListener('click', (e) => { const a = e.target.closest('[data-l]'); if (a) { e.preventDefault(); NewsKit.read({ link: a.dataset.l, title: a.dataset.t }); } });
  }
  async function editHotspots() {
    const saved = await Coll.list('wm.hotspots'); const list = saved.length ? saved : HOTSPOTS.map((h, i) => ({ ...h, order: i }));
    const body = h(`<div><p class="muted" style="margin-top:0">Each hotspot tracks a news search query and is placed on the map at its coordinates.</p><table class="table"><thead><tr><th>Name</th><th>Search query</th><th>Lat</th><th>Lon</th><th></th></tr></thead><tbody></tbody></table><button class="btn sm" id="hs-add" style="margin-top:8px">${icon('plus')}Add hotspot</button></div>`);
    const tb = body.querySelector('tbody');
    const row = (x = {}) => { const tr = h(`<tr><td><input class="input sm" value="${attr(x.name || '')}"></td><td><input class="input sm" value="${attr(x.q || '')}"></td><td><input class="input sm" style="width:70px" value="${x.lat ?? ''}"></td><td><input class="input sm" style="width:70px" value="${x.lon ?? ''}"></td><td><button class="btn icon sm ghost">${icon('trash')}</button></td></tr>`); tr.querySelector('button').onclick = () => tr.remove(); tb.appendChild(tr); };
    list.forEach(row); body.querySelector('#hs-add').onclick = () => row();
    UI.modal({ title: 'Watchlist hotspots', icon: 'target', size: 'wide', body, actions: [{ label: 'Restore defaults', onClick: async () => { await Coll.clear('wm.hotspots'); loadHotspots(); } }, { label: 'Save', kind: 'primary', onClick: async () => {
      await Coll.clear('wm.hotspots'); const rows = [...tb.querySelectorAll('tr')].map((tr, i) => { const v = [...tr.querySelectorAll('input')].map((x) => x.value.trim()); return { name: v[0], q: v[1] || v[0], lat: +v[2], lon: +v[3], order: i }; }).filter((x) => x.name && !isNaN(x.lat) && !isNaN(x.lon));
      await Coll.putMany('wm.hotspots', rows); UI.toast('Hotspots saved', 'ok'); loadHotspots();
    } }] });
  }
  async function loadMarkets() {
    try {
      const [m, c] = await Promise.all([Feeds.markets(), Feeds.crypto().catch(() => [])]);
      S.data.markets = m; S.data.crypto = c;
      const items = [...m.filter((x) => !x.error).map((x) => ({ n: x.name, p: x.price, c: x.pct, d: x.price < 10 ? 4 : 2 })), ...c.map((x) => ({ n: x.sym, p: x.price, c: x.pct, d: x.price < 10 ? 4 : 2 }))];
      $('#wm-ticker', root).innerHTML = `<div class="ticker-track" style="--dur:${items.length * 4}s">${items.map((x) => `<span class="tk"><b>${esc(x.n)}</b><span class="mono">${fmt.num(x.p, x.d)}</span><span class="mono ${x.c >= 0 ? 'delta-up' : 'delta-down'}">${x.c >= 0 ? '▲' : '▼'} ${Math.abs(x.c).toFixed(2)}%</span></span>`).join('')}</div>`;
    } catch (e) { $('#wm-ticker', root).innerHTML = `<span class="faint" style="padding:0 12px">Markets unavailable (${esc(e.message)})</span>`; }
  }

  // ---------------------------------------------------------------- live tv
  async function playTv(id) {
    const frame = $('#wm-tv', root); if (!window.NewsKit) return;
    const ch = NewsKit.CHANNELS.find((c) => c.id === id) || NewsKit.CHANNELS[0];
    Store.set('wm.liveChannel', ch.id);
    frame.innerHTML = `<div class="empty" style="position:absolute;inset:0;padding:0"><span class="spinner"></span><span style="font-size:12px">Tuning ${esc(ch.name)}…</span></div>`;
    try { const r = await NewsKit.resolve(ch); frame.innerHTML = r.videoId ? `<iframe src="${YT.embed(r.videoId, { mute: true })}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>` : `<div class="empty" style="position:absolute;inset:0;padding:10px">${icon('tv')}<span>${esc(ch.name)} is not live right now</span></div>`; }
    catch (e) { frame.innerHTML = `<div class="empty" style="position:absolute;inset:0">${icon('wifi-off')}<span>${esc(e.message)}</span></div>`; }
  }

  // ================================================================ globe (three.js)
  function initGlobe() {
    const host = $('#wm-globe', root); const W = () => host.clientWidth, H = () => host.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setPixelRatio(devicePixelRatio); renderer.setSize(W(), H()); host.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(42, W() / H(), 0.1, 100); camera.position.set(0, 0, 4.4);
    const earth = new THREE.Group(); scene.add(earth);
    const R = 1; const v3 = (lat, lon, r = R) => { const phi = (90 - lat) * Math.PI / 180, th = (lon + 180) * Math.PI / 180; return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th)); };
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 96), new THREE.MeshPhongMaterial({ color: 0x0c1220, emissive: 0x05070d, shininess: 8, specular: 0x223344 }));
    earth.add(sphere);
    // country borders
    const pos = []; GeoKit.WORLD.features.forEach((f) => { const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates; polys.forEach((p) => p.forEach((ring) => { for (let i = 1; i < ring.length; i++) { const a = v3(ring[i - 1][1], ring[i - 1][0], 1.0015), b = v3(ring[i][1], ring[i][0], 1.0015); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); } })); });
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    earth.add(new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0x5b6b8c, transparent: true, opacity: 0.55 })));
    // graticule
    const gp = []; for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 3) { const a = v3(lat, lon, 1.001), b = v3(lat, lon + 3, 1.001); gp.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    for (let lon = -180; lon < 180; lon += 30) for (let lat = -87; lat < 87; lat += 3) { const a = v3(lat, lon, 1.001), b = v3(lat + 3, lon, 1.001); gp.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); earth.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.6 })));
    // atmosphere
    const atm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 64, 64), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#6366f1') } }, vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform vec3 c; varying vec3 vN; void main(){ float i = pow(0.72 - dot(vN, vec3(0,0,1.0)), 3.0); gl_FragColor = vec4(c, 1.0) * i; }' }));
    scene.add(atm);
    // stars
    const sp = []; for (let i = 0; i < 2500; i++) { const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, k = Math.sqrt(1 - u * u); const v = new THREE.Vector3(k * Math.cos(t), u, k * Math.sin(t)).multiplyScalar(30 + Math.random() * 30); sp.push(v.x, v.y, v.z); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.06, transparent: true, opacity: 0.7 })));
    // lights (sun at subsolar point)
    scene.add(new THREE.AmbientLight(0x6b7280, 0.55)); const sun = new THREE.DirectionalLight(0xffffff, 1.2); scene.add(sun);
    const placeSun = () => { const s = Geo.subsolar(); const p = v3(s.lat, s.lon, 10); sun.position.copy(p.applyMatrix4(earth.matrixWorld)); };
    const markers = new THREE.Group(); earth.add(markers); const pickables = [];
    const addPoint = (lat, lon, color, size, info, h = 1.01) => { const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 12), new THREE.MeshBasicMaterial({ color })); m.position.copy(v3(lat, lon, h)); m.userData = info; markers.add(m); pickables.push(m); return m; };
    const refresh = () => {
      markers.clear(); pickables.length = 0; const on = (k) => S.map.hasLayer(S.layers[k]);
      if (on('quakes')) (S.data.quakes || []).forEach((q) => addPoint(q.lat, q.lon, new THREE.Color(sevColor(q.mag)), 0.004 + q.mag * 0.0028, `<b>M${q.mag.toFixed(1)}</b> ${esc(q.place)}<div class="faint">${fmt.ago(q.time)} · ${q.depth.toFixed(0)} km</div>`));
      if (on('disasters')) (S.data.gdacs || []).filter((e) => e.current || new Date(e.to) > Date.now() - 7 * 86400000).forEach((e) => addPoint(e.lat, e.lon, new THREE.Color(lvlColor(e.level)), 0.016, `<b>${esc(e.typeName)} · ${e.level}</b><div>${esc(e.country || e.name)}</div>`, 1.012));
      if (on('eonet')) (S.data.eonet || []).forEach((e) => addPoint(e.lat, e.lon, new THREE.Color((EONET_IC[e.catId] || [0, '#a78bfa'])[1]), 0.008, `<b>${esc(e.title)}</b><div class="faint">${esc(e.cat)}</div>`));
      if (on('hotspots')) (S.data.hotspots || []).forEach((h) => addPoint(h.lat, h.lon, new THREE.Color('#ec4899'), 0.008 + Math.min(0.014, h.count24 * 0.0004), `<b>${esc(h.name)}</b><div>${h.count24} headlines (24h)</div>`, 1.014));
      if (on('iss') && S.data.iss) {
        const p = S.data.iss; addPoint(p.lat, p.lon, new THREE.Color('#38bdf8'), 0.022, `<b>ISS</b> ${fmt.coord(p.lat, p.lon, 1)} · ${fmt.num(p.alt, 0)} km`, 1 + p.alt / 6371);
        if (S.data.issTrack) { const pts = S.data.issTrack.map((t) => v3(t.lat, t.lon, 1 + p.alt / 6371)); markers.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 }))); }
      }
    };
    // interaction
    let drag = null, vel = { x: 0, y: 0.0012 }, auto = true, dist = 4.2;
    earth.rotation.y = -((Store.get('loc.lon') || 0) + 90) * Math.PI / 180; earth.rotation.x = (Store.get('loc.lat') || 20) * Math.PI / 180 * 0.6;
    const cv = renderer.domElement; const tip = h('<div class="globe-tip hidden"></div>'); host.appendChild(tip);
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; auto = false; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; vel.y = dx * 0.0045 / dist * 3; vel.x = dy * 0.0045 / dist * 3; earth.rotation.y += vel.y; earth.rotation.x = clamp(earth.rotation.x + vel.x, -1.3, 1.3); drag = { x: e.clientX, y: e.clientY }; return; }
      const r = cv.getBoundingClientRect(); const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(pickables)[0]; const front = hit && ray.intersectObject(sphere)[0];
      if (hit && (!front || hit.distance <= front.distance + 0.02)) { tip.innerHTML = hit.object.userData; tip.classList.remove('hidden'); tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 10) + 'px'; cv.style.cursor = 'pointer'; } else { tip.classList.add('hidden'); cv.style.cursor = 'grab'; }
    });
    cv.addEventListener('pointerup', () => { drag = null; setTimeout(() => (auto = true), 4000); });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); dist = clamp(dist + e.deltaY * 0.002, 1.5, 6); }, { passive: false });
    const resize = () => { renderer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix(); };
    new ResizeObserver(resize).observe(host);
    const loop = () => {
      requestAnimationFrame(loop);
      if (S.mode !== 'globe' || App.current !== 'world') return;
      if (auto) earth.rotation.y += 0.0009; else if (!drag) { earth.rotation.y += vel.y *= 0.95; earth.rotation.x = clamp(earth.rotation.x + (vel.x *= 0.95), -1.3, 1.3); }
      camera.position.z += (dist - camera.position.z) * 0.12; earth.updateMatrixWorld(); placeSun(); renderer.render(scene, camera);
    };
    refresh(); loop();
    return { refresh };
  }

  // ================================================================ countries
  async function loadCountryDirectory() {
    const q = `SELECT ?iso2 ?iso3 ?name ?article (SAMPLE(?capName) AS ?capital) (SAMPLE(?capCoord) AS ?capitalCoord) (GROUP_CONCAT(DISTINCT ?hosName; separator="|") AS ?heads) (GROUP_CONCAT(DISTINCT ?hogName; separator="|") AS ?govs) (MAX(?pop) AS ?population) (SAMPLE(?area) AS ?areaKm2) (GROUP_CONCAT(DISTINCT ?curCode; separator="|") AS ?currencies) (GROUP_CONCAT(DISTINCT ?curName; separator="|") AS ?currencyNames) (GROUP_CONCAT(DISTINCT ?govName; separator="|") AS ?government) (GROUP_CONCAT(DISTINCT ?langName; separator="|") AS ?languages) (SAMPLE(?call) AS ?calling) (SAMPLE(?tldName) AS ?tld) (SAMPLE(?incep) AS ?inception) (GROUP_CONCAT(DISTINCT ?nbIso; separator="|") AS ?neighbors) (SAMPLE(?driving) AS ?drivingSide) (MAX(?gdpN) AS ?gdpNominal) (MAX(?lifeE) AS ?lifeExp) (MAX(?hdiV) AS ?hdi) WHERE {
      ?c wdt:P31 wd:Q3624078; wdt:P297 ?iso2 . FILTER NOT EXISTS { ?c wdt:P31 wd:Q3024240 } ?c rdfs:label ?name FILTER(lang(?name)="en")
      OPTIONAL { ?c wdt:P298 ?iso3 } OPTIONAL { ?article schema:about ?c; schema:isPartOf <https://en.wikipedia.org/> }
      OPTIONAL { ?c wdt:P36 ?cap . ?cap rdfs:label ?capName FILTER(lang(?capName)="en") OPTIONAL { ?cap wdt:P625 ?capCoord } }
      OPTIONAL { ?c wdt:P35 ?hos . ?hos rdfs:label ?hosName FILTER(lang(?hosName)="en") } OPTIONAL { ?c wdt:P6 ?hog . ?hog rdfs:label ?hogName FILTER(lang(?hogName)="en") }
      OPTIONAL { ?c wdt:P1082 ?pop } OPTIONAL { ?c wdt:P2046 ?area } OPTIONAL { ?c wdt:P38 ?cur . ?cur wdt:P498 ?curCode . ?cur rdfs:label ?curName FILTER(lang(?curName)="en") }
      OPTIONAL { ?c wdt:P122 ?gov . ?gov rdfs:label ?govName FILTER(lang(?govName)="en") } OPTIONAL { ?c wdt:P37 ?lang . ?lang rdfs:label ?langName FILTER(lang(?langName)="en") }
      OPTIONAL { ?c wdt:P474 ?call } OPTIONAL { ?c wdt:P78 ?tldI . ?tldI rdfs:label ?tldName FILTER(lang(?tldName)="en") } OPTIONAL { ?c wdt:P571 ?incep }
      OPTIONAL { ?c wdt:P47 ?nb . ?nb wdt:P297 ?nbIso } OPTIONAL { ?c wdt:P1622 ?dr . ?dr rdfs:label ?driving FILTER(lang(?driving)="en") } OPTIONAL { ?c wdt:P2131 ?gdpN } OPTIONAL { ?c wdt:P2250 ?lifeE } OPTIONAL { ?c wdt:P1081 ?hdiV }
    } GROUP BY ?iso2 ?iso3 ?name ?article`;
    const j = await Net.json('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { ttl: 86400, timeout: 60000, key: 'wd:countries:v3', headers: { Accept: 'application/sparql-results+json' } });
    const split = (s) => (s ? s.split('|').filter(Boolean) : []);
    S.countries = j.results.bindings.map((b) => { const v = (k) => b[k]?.value; const cc = v('capitalCoord'); const m = cc && /Point\(([-\d.]+) ([-\d.]+)\)/.exec(cc); const geo = GeoKit.byA2[v('iso2')]?.properties || {};
      return { a2: v('iso2'), a3: v('iso3'), name: v('name'), article: v('article'), capital: v('capital'), capLat: m ? +m[2] : null, capLon: m ? +m[1] : null, heads: split(v('heads')), govs: split(v('govs')), wdPop: +v('population') || null, area: +v('areaKm2') || null, currencies: split(v('currencies')), currencyNames: split(v('currencyNames')), government: split(v('government')), languages: split(v('languages')), calling: v('calling'), tld: v('tld'), inception: v('inception'), neighbors: split(v('neighbors')), driving: v('drivingSide'), wdGdp: +v('gdpNominal') || null, wdLife: +v('lifeExp') || null, hdi: +v('hdi') || null, continent: geo.c || '', region: geo.r || '' }; })
      .sort((a, b) => a.name.localeCompare(b.name));
    // World Bank latest values (bulk)
    await Promise.all(['population', 'gdp', 'gdppc', 'growth', 'inflation', 'life'].map(async (k) => {
      try { const pages = await Net.json(`https://api.worldbank.org/v2/country/all/indicator/${WB[k][0]}?format=json&mrnev=1&per_page=300`, { ttl: 86400 * 3, timeout: 30000, retries: 3 }); const map = {}; (pages[1] || []).forEach((r) => { if (r.value != null && !map[r.countryiso3code]) map[r.countryiso3code] = { v: r.value, y: r.date }; }); S.wbLatest[k] = map; } catch (e) { console.warn('wb', k, e.message); }
    }));
  }
  const metricVal = (c, k) => (k === 'area' ? c.area : S.wbLatest[k]?.[c.a3]?.v ?? (k === 'population' ? c.wdPop : k === 'gdp' ? c.wdGdp : k === 'life' ? c.wdLife : null));

  async function showCountries() {
    const el = $('#wm-cview', root);
    if (!S.countries) {
      el.innerHTML = `<div style="grid-column:1/-1">${UI.empty('globe', 'Loading live country intelligence…', 'Querying Wikidata (current leaders, capitals, currencies) and the World Bank (latest indicators).')}<div style="width:200px;margin:0 auto">${UI.skel(3, 10)}</div></div>`;
      try { await loadCountryDirectory(); } catch (e) { el.innerHTML = `<div style="grid-column:1/-1">${UI.empty('wifi-off', 'Could not load country data', esc(e.message) + '<br>Data is cached after the first successful load.', `<button class="btn" id="cretry">${icon('refresh')}Retry</button>`)}</div>`; $('#cretry', el).onclick = showCountries; return; }
    }
    el.innerHTML = `<div class="panel-col"><div class="toolbar" style="flex-direction:column;align-items:stretch"><div class="input-icon">${icon('search')}<input class="input" id="cq" placeholder="Search ${S.countries.length} countries, capitals, leaders…"></div>
      <div class="row" style="gap:6px"><select class="select sm grow" id="creg"><option value="">All regions</option>${[...new Set(S.countries.map((c) => c.continent).filter(Boolean))].sort().map((r) => `<option>${esc(r)}</option>`).join('')}</select>
      <select class="select sm grow" id="csort">${[['name', 'Name'], ['population', 'Population'], ['gdp', 'GDP'], ['gdppc', 'GDP per capita'], ['growth', 'GDP growth'], ['inflation', 'Inflation'], ['life', 'Life expectancy'], ['area', 'Area']].map(([v, l]) => `<option value="${v}" ${S.metric === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <div class="feed" id="clist"></div></div><div class="dossier" id="cdos"></div>`;
    const draw = () => {
      const q = $('#cq', el).value.toLowerCase(), reg = $('#creg', el).value, sort = $('#csort', el).value; S.metric = sort === 'name' ? S.metric : sort;
      let list = S.countries.filter((c) => (!reg || c.continent === reg) && (!q || [c.name, c.capital, ...c.heads, ...c.govs, c.a2, c.a3].join(' ').toLowerCase().includes(q)));
      if (sort !== 'name') list = list.slice().sort((a, b) => (metricVal(b, sort) ?? -Infinity) - (metricVal(a, sort) ?? -Infinity));
      const mk = sort === 'name' ? 'population' : sort; const fm = mk === 'area' ? (v) => fmt.compact(v) + ' km²' : WB[mk][2];
      $('#clist', el).innerHTML = list.map((c, i) => `<div class="cl-row ${S.sel === c.a2 ? 'on' : ''}" data-cc="${c.a2}">${sort !== 'name' ? `<span class="faint mono" style="width:22px;font-size:11px">${i + 1}</span>` : ''}${UI.flag(c.a2)}<div class="grow" style="min-width:0"><div class="truncate" style="font-weight:540">${esc(c.name)}</div><div class="faint truncate" style="font-size:11.5px">${esc(c.capital || '')}${c.continent ? ' · ' + esc(c.continent) : ''}</div></div><span class="mono faint" style="font-size:11.5px">${metricVal(c, mk) != null ? fm(metricVal(c, mk)) : ''}</span></div>`).join('');
    };
    el.oninput = el.onchange = (e) => { if (e.target.matches('#cq,#creg,#csort')) { draw(); if (!S.sel && e.target.id === 'csort') overview(); } };
    $('#clist', el).addEventListener('click', (e) => { const r = e.target.closest('[data-cc]'); if (r) openCountry(r.dataset.cc); });
    draw();
    if (S.sel) openCountry(S.sel); else overview();
  }

  function overview() {
    const el = $('#cdos', root); const k = S.metric || 'population'; const fm = k === 'area' ? (v) => fmt.compact(v) + ' km²' : WB[k][2];
    el.innerHTML = `<div class="page-h"><div><div class="h1">Country Intelligence</div><div class="muted">Live from Wikidata & World Bank · ${S.countries.length} sovereign states · choose a country for its full dossier</div></div><select class="select" id="cmet">${['population', 'gdp', 'gdppc', 'growth', 'inflation', 'life', 'area'].map((m) => `<option value="${m}" ${m === k ? 'selected' : ''}>${m === 'area' ? 'Area' : WB[m][1]}</option>`).join('')}</select></div>
      <div class="card" style="height:440px;overflow:hidden;position:relative"><div id="cmap" style="position:absolute;inset:0"></div></div>
      <div class="grid g2" style="margin-top:14px"><div class="card"><div class="card-h"><div class="title">${icon('trending-up')}Highest</div></div><div class="card-b" id="ctop"></div></div><div class="card"><div class="card-h"><div class="title">${icon('trending-down')}Lowest</div></div><div class="card-b" id="cbot"></div></div></div>`;
    $('#cmet', el).onchange = (e) => { S.metric = e.target.value; overview(); };
    const vals = S.countries.map((c) => ({ c, v: metricVal(c, k) })).filter((x) => x.v != null).sort((a, b) => b.v - a.v);
    const q = (p) => vals[Math.floor((vals.length - 1) * p)]?.v; const breaks = [q(0.8), q(0.6), q(0.4), q(0.2)]; const pal = ['#4338ca', '#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe'];
    const colorOf = (v) => (v == null ? '#1f2430' : v >= breaks[0] ? pal[0] : v >= breaks[1] ? pal[1] : v >= breaks[2] ? pal[2] : v >= breaks[3] ? pal[3] : pal[4]);
    const map = L.map($('#cmap', el), { zoomControl: false, attributionControl: false, worldCopyJump: true, minZoom: 1.5, zoomSnap: 0.25 }).setView([25, 10], 1.75);
    $('#cmap', el).style.background = 'var(--surface-2)';
    const byA2 = Object.fromEntries(S.countries.map((c) => [c.a2, c]));
    L.geoJSON(GeoKit.WORLD, { style: (f) => { const c = byA2[f.properties.a2]; return { color: '#0b0d12', weight: .6, fillColor: colorOf(c ? metricVal(c, k) : null), fillOpacity: 1 }; }, onEachFeature: (f, l) => { const c = byA2[f.properties.a2]; l.bindTooltip(`<b>${esc(f.properties.n)}</b><br>${c && metricVal(c, k) != null ? fm(metricVal(c, k)) : 'n/a'}`, { sticky: true }); if (c) l.on('click', () => openCountry(c.a2)); } }).addTo(map);
    setTimeout(() => map.invalidateSize(), 50);
    const rows = (arr) => Charts.bars(arr.map((x) => ({ label: x.c.name, value: Math.abs(x.v), color: x.v < 0 ? 'var(--bad)' : undefined })), { fmtV: (v) => fm(v), labelW: 130 });
    $('#ctop', el).innerHTML = rows(vals.slice(0, 10)); $('#cbot', el).innerHTML = rows(vals.slice(-10).reverse());
  }

  async function openCountry(a2) {
    const c = S.countries.find((x) => x.a2 === a2); if (!c) return; S.sel = a2;
    $$('#clist .cl-row', root).forEach((r) => r.classList.toggle('on', r.dataset.cc === a2));
    const el = $('#cdos', root); if (!el) return; el.scrollTop = 0;
    const wb = (k) => S.wbLatest[k]?.[c.a3];
    const pop = wb('population')?.v ?? c.wdPop;
    const ed = NEWS_ED[a2];
    el.innerHTML = `<div class="row" style="gap:16px;align-items:flex-start;margin-bottom:18px"><img src="https://flagcdn.com/w160/${a2.toLowerCase()}.png" style="width:96px;border-radius:8px;box-shadow:0 0 0 1px var(--border),0 10px 30px -10px #000" onerror="this.remove()">
        <div class="grow"><div class="row" style="gap:10px"><div class="h1" style="font-size:28px">${esc(c.name)}</div><span class="badge mono">${a2} · ${esc(c.a3 || '')}</span></div><div class="muted">${esc([c.region, c.continent].filter(Boolean).join(' · '))}${c.government.length ? ' · ' + esc(c.government.slice(0, 2).join(', ')) : ''}</div>
        <div class="row wrap" style="margin-top:10px;gap:6px"><button class="btn sm" id="c-map">${icon('map')}Show on map</button>${c.article ? `<button class="btn sm" id="c-wiki">${icon('book-open')}Wikipedia</button>` : ''}<button class="btn sm" id="c-news">${icon('newspaper')}All news</button><button class="btn sm" id="c-tv">${icon('tv')}Live TV</button><button class="btn sm ghost" id="c-back">${icon('arrow-left')}Overview</button></div></div>
        <div class="fact" style="min-width:220px" id="c-clock"><div class="l">Local time · ${esc(c.capital || '')}</div><div class="v mono" style="font-size:22px">—</div><div class="s" id="c-wx">Loading weather…</div></div></div>
      <div class="grid g4" style="margin-bottom:14px">
        ${fact('Head of state', c.heads.join(', ') || '—', 'Live from Wikidata')}${fact('Head of government', c.govs.join(', ') || '—', 'Live from Wikidata')}
        ${fact('Capital', c.capital || '—', c.capLat != null ? fmt.coord(c.capLat, c.capLon, 2) : '')}${fact('Population', pop ? fmt.compact(pop, 2) : '—', wb('population') ? 'World Bank ' + wb('population').y : 'Wikidata')}
        ${fact('GDP', wb('gdp') ? '$' + fmt.compact(wb('gdp').v, 2) : c.wdGdp ? '$' + fmt.compact(c.wdGdp, 2) : '—', wb('gdp') ? `${wb('gdp').y} · ${wb('growth') ? fmt.pct(wb('growth').v, 1, true) + ' growth' : ''}` : c.wdGdp ? 'Wikidata (nominal)' : '')}${fact('GDP per capita', wb('gdppc') ? '$' + fmt.num(wb('gdppc').v, 0) : '—', wb('gdppc')?.y || '')}
        ${fact('Area', c.area ? fmt.num(c.area, 0) + ' km²' : '—', pop && c.area ? fmt.num(pop / c.area, 0) + ' people / km²' : '')}<div class="fact" id="c-fx"><div class="l">Currency</div><div class="v">${esc(c.currencies.join(', ') || '—')}</div><div class="s">${esc(c.currencyNames.join(', '))}</div></div>
        ${fact('Languages', c.languages.slice(0, 4).join(', ') || '—', c.languages.length > 4 ? `+${c.languages.length - 4} more` : 'Official')}${fact('Calling code · TLD', `${c.calling || '—'} · ${c.tld || '—'}`, c.driving ? 'Drives on the ' + c.driving : '')}
        ${fact('Inception', c.inception ? new Date(c.inception).getUTCFullYear() : '—', c.inception ? fmt.date(c.inception, { year: 'numeric', month: 'long', day: 'numeric' }) : '')}${fact('Life expectancy', wb('life') ? fmt.num(wb('life').v, 1) + ' years' : c.wdLife ? fmt.num(c.wdLife, 1) + ' years' : '—', [wb('inflation') ? 'Inflation ' + fmt.pct(wb('inflation').v, 1) + ' (' + wb('inflation').y + ')' : '', c.hdi ? 'HDI ' + c.hdi.toFixed(3) : ''].filter(Boolean).join(' · '))}
      </div>
      ${c.neighbors.length ? `<div class="row wrap" style="gap:6px;margin-bottom:16px"><span class="eyebrow" style="margin-right:4px">Borders</span>${c.neighbors.map((n) => { const x = S.countries.find((y) => y.a2 === n); return x ? `<span class="chip" data-nb="${n}">${UI.flag(n, 20)}${esc(x.name)}</span>` : ''; }).join('')}</div>` : ''}
      <div class="grid" style="grid-template-columns:1.25fr 1fr;gap:14px;margin-bottom:14px">
        <div class="card"><div class="card-h"><div class="title">${icon('book-open')}Overview</div><span class="faint" style="font-size:11px">Wikipedia</span></div><div class="card-b" id="c-sum">${UI.skel(4, 14)}</div></div>
        <div class="card" style="overflow:hidden"><div id="c-minimap" style="height:100%;min-height:260px"></div></div></div>
      <div class="card" style="margin-bottom:14px"><div class="card-h"><div class="title">${icon('bar-chart')}Economy & society — World Bank time series</div><span class="faint" style="font-size:11px">hover a card for the latest year</span></div><div class="card-b grid g4" id="c-ind">${UI.skel(4, 70)}</div></div>
      <div class="grid g2" style="gap:14px">
        <div class="card"><div class="card-h"><div class="title">${icon('newspaper')}Latest headlines</div>${ed && ed[1] !== 'US' ? UI.seg([['en', 'English'], ['local', 'Local press']], 'en', (v) => loadCountryNews(c, v)).outerHTML : ''}</div><div id="c-news-l" style="max-height:520px;overflow:auto">${UI.skel(6, 40)}</div></div>
        <div class="col" style="gap:14px"><div class="card"><div class="card-h"><div class="title">${icon('alert')}Live situation</div></div><div class="card-b" id="c-sit">${UI.skel(4, 20)}</div></div>
        <div class="card"><div class="card-h"><div class="title">${icon('flag')}Upcoming public holidays</div></div><div id="c-hol">${UI.skel(3, 30)}</div></div></div>
      </div>`;
    el.querySelectorAll('[data-nb]').forEach((x) => (x.onclick = () => openCountry(x.dataset.nb)));
    $('#c-back', el).onclick = () => { S.sel = null; $$('#clist .cl-row', root).forEach((r) => r.classList.remove('on')); overview(); };
    $('#c-map', el).onclick = () => { setMode('map'); const b = GeoKit.countryBounds(a2); if (b) S.map.fitBounds(b, { padding: [30, 30] }); };
    if (c.article) $('#c-wiki', el).onclick = () => openUrl(c.article);
    $('#c-news', el).onclick = () => App.go('news', { query: c.name });
    $('#c-tv', el).onclick = () => App.go('news', { tab: 'tv', country: a2 });
    const segEl = el.querySelector('.card-h .seg'); if (segEl) segEl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { segEl.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); loadCountryNews(c, b.dataset.v); } });
    // minimap
    setTimeout(() => { const mm = L.map($('#c-minimap', el), { zoomControl: false, attributionControl: false, dragging: true, scrollWheelZoom: false }); $('#c-minimap', el).style.background = 'var(--surface-2)'; GeoKit.vectorBase(mm).addTo(mm); const f = GeoKit.byA2[a2]; if (f) { const g = L.geoJSON(f, { style: { color: 'var(--accent)', weight: 2, fillColor: '#6366f1', fillOpacity: .35 } }).addTo(mm); mm.fitBounds(g.getBounds(), { padding: [20, 20], maxZoom: 6 }); } else mm.setView([c.capLat || 0, c.capLon || 0], 4); if (c.capLat != null) L.circleMarker([c.capLat, c.capLon], { radius: 5, color: '#fff', fillColor: '#f59e0b', fillOpacity: 1, weight: 2 }).bindTooltip(c.capital, { permanent: true, direction: 'right', className: 'map-label' }).addTo(mm); }, 30);
    // async blocks
    loadWikiSummary(c); loadIndicators(c); loadCountryNews(c, 'en'); loadSituation(c); loadCapital(c); loadFx(c);
    Feeds.holidays(a2).then((hs) => { const up = hs.filter((x) => new Date(x.date) >= new Date(fmt.iso())).slice(0, 6); $('#c-hol', root).innerHTML = up.length ? `<div class="list">${up.map((x) => `<div class="li" style="cursor:default"><div class="grow"><div>${esc(x.name)}</div><div class="sub">${fmt.date(x.date, { weekday: 'long', month: 'long', day: 'numeric' })}</div></div><span class="faint" style="font-size:11.5px">${fmt.until(x.date + 'T00:00')}</span></div>`).join('')}</div>` : `<div class="card-b faint">No upcoming data for ${esc(c.name)} (source: Nager.Date)</div>`; });
  }
  const fact = (l, v, s = '') => `<div class="fact"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div>${s ? `<div class="s">${esc(s)}</div>` : ''}</div>`;
  async function loadWikiSummary(c) {
    const box = $('#c-sum', root);
    try { const title = decodeURIComponent((c.article || '').split('/wiki/')[1] || c.name); const j = await Net.json(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, { ttl: 86400 * 3 }); if (S.sel !== c.a2) return; box.innerHTML = `${j.thumbnail ? `<img src="${attr(j.thumbnail.source)}" style="float:right;max-width:140px;max-height:120px;border-radius:10px;margin:0 0 10px 14px;object-fit:cover">` : ''}<div style="font-size:13.5px;line-height:1.65">${esc(j.extract)}</div><div class="faint" style="font-size:11px;margin-top:8px">Revision ${esc(j.revision || '')} · ${j.timestamp ? 'edited ' + fmt.ago(j.timestamp) : ''}</div>`; }
    catch (e) { box.innerHTML = `<span class="faint">Summary unavailable (${esc(e.message)})</span>`; }
  }
  async function loadIndicators(c) {
    const box = $('#c-ind', root); const keys = ['gdp', 'growth', 'gdppc', 'inflation', 'unemployment', 'population', 'life', 'military', 'exports', 'internet', 'urban', 'fertility', 'debt', 'current', 'co2', 'gini'];
    const res = await Promise.allSettled(keys.map((k) => Net.json(`https://api.worldbank.org/v2/country/${c.a3}/indicator/${WB[k][0]}?format=json`, { ttl: 86400 * 3, timeout: 25000, retries: 3 })));
    if (S.sel !== c.a2) return;
    const cards = keys.map((k, i) => { const r = res[i]; if (r.status !== 'fulfilled' || !Array.isArray(r.value[1])) return null; const series = r.value[1].filter((x) => x.value != null).reverse(); if (!series.length) return null; const last = series[series.length - 1]; const prev = series[series.length - 2]; const d = prev ? last.value - prev.value : null; return `<div class="ind" title="${esc(WB[k][1])}: ${WB[k][2](last.value)} (${last.date})"><div class="faint" style="font-size:11.5px">${esc(WB[k][1])}</div><div class="v">${WB[k][2](last.value)}</div><div class="row between" style="font-size:11px"><span class="faint">${series[0].date}–${last.date}</span>${d != null ? `<span class="${d >= 0 ? 'delta-up' : 'delta-down'}">${d >= 0 ? '▲' : '▼'}</span>` : ''}</div>${Charts.spark(series.map((x) => x.value), { w: 210, h: 36, color: k === 'inflation' || k === 'unemployment' || k === 'debt' ? 'var(--warn)' : 'var(--accent)' })}</div>`; }).filter(Boolean);
    box.innerHTML = cards.join('') || '<span class="faint">World Bank data is unavailable right now (the API is not responding). Cached values appear automatically once a request succeeds.</span>';
    // backfill headline facts from the series when the bulk "latest values" request failed
    const latest = (k) => { const i = keys.indexOf(k); const r = res[i]; if (r?.status !== 'fulfilled' || !Array.isArray(r.value[1])) return null; const x = r.value[1].find((y) => y.value != null); return x ? { v: x.value, y: x.date } : null; };
    const setFact = (label, value, sub) => { const f = [...root.querySelectorAll('#cdos .fact')].find((e) => e.querySelector('.l')?.textContent === label); if (f && f.querySelector('.v').textContent === '—') { f.querySelector('.v').textContent = value; const sEl = f.querySelector('.s'); if (sEl) sEl.textContent = sub; else f.insertAdjacentHTML('beforeend', `<div class="s">${esc(sub)}</div>`); } };
    const g = latest('gdp'), gp = latest('gdppc'), lf = latest('life'), pp = latest('population'), gr = latest('growth');
    if (g) setFact('GDP', '$' + fmt.compact(g.v, 2), `${g.y}${gr ? ' · ' + fmt.pct(gr.v, 1, true) + ' growth' : ''}`);
    if (gp) setFact('GDP per capita', '$' + fmt.num(gp.v, 0), gp.y);
    if (lf) setFact('Life expectancy', fmt.num(lf.v, 1) + ' years', 'World Bank ' + lf.y);
    if (pp && !S.wbLatest.population?.[c.a3]) { const f = [...root.querySelectorAll('#cdos .fact')].find((e) => e.querySelector('.l')?.textContent === 'Population'); if (f) { f.querySelector('.v').textContent = fmt.compact(pp.v, 2); f.querySelector('.s').textContent = 'World Bank ' + pp.y; } }
    box.querySelectorAll('svg').forEach((s) => (s.style.width = '100%'));
  }
  async function loadCountryNews(c, mode) {
    const box = $('#c-news-l', root); box.innerHTML = UI.skel(6, 40);
    try { const ed = NEWS_ED[c.a2]; const f = mode === 'local' && ed ? await Net.googleNews('', { hl: ed[0], gl: ed[1] }) : await Net.googleNews(`"${c.name}"`, { hl: 'en-US', gl: 'US' }); if (S.sel !== c.a2) return;
      box.innerHTML = `<div class="list">${f.items.slice(0, 20).map((a) => `<a class="li" href="#" data-l="${attr(a.link)}" data-t="${attr(a.title)}"><div class="grow"><div style="color:var(--text);font-weight:500">${esc(a.title)}</div><div class="sub">${esc(a.source)} · ${a.date ? fmt.ago(a.date) : ''}</div></div></a>`).join('')}</div>`;
      box.onclick = (e) => { const a = e.target.closest('[data-l]'); if (a) { e.preventDefault(); NewsKit.read({ link: a.dataset.l, title: a.dataset.t }); } };
    } catch (e) { box.innerHTML = `<div class="card-b faint">Headlines unavailable (${esc(e.message)})</div>`; }
  }
  async function loadSituation(c) {
    const box = $('#c-sit', root); const f = GeoKit.byA2[c.a2]; const rows = [];
    try { const qs = await Feeds.quakes('week', 2.5); const inC = f ? qs.filter((q) => { const p = GeoKit.countryAt(q.lat, q.lon); return p && p.a2 === c.a2; }) : []; rows.push(`<div class="li" style="cursor:default">${icon('activity', 'warn')}<div class="grow"><div>${inC.length} earthquakes ≥ M2.5 this week</div><div class="sub">${inC[0] ? `Strongest M${Math.max(...inC.map((q) => q.mag)).toFixed(1)} · latest ${fmt.ago(inC[0].time)}` : 'None recorded on land'}</div></div></div>`); } catch { }
    try { const g = await Feeds.gdacs(); const ev = g.filter((e) => e.iso3 === c.a3 || (e.country || '').includes(c.name)); rows.push(`<div class="li" style="cursor:default">${icon('alert', ev.some((e) => e.level === 'Red') ? 'bad' : 'warn')}<div class="grow"><div>${ev.length} GDACS disaster alerts (21 days)</div><div class="sub">${ev.slice(0, 2).map((e) => esc(`${e.level} ${e.typeName}`)).join(' · ') || 'No alerts'}</div></div></div>`); } catch { }
    try { const o = await Feeds.outages(); const x = o.find((y) => y.code === c.a2); rows.push(`<div class="li" style="cursor:default">${icon(x ? 'wifi-off' : 'wifi', x ? 'bad' : 'ok')}<div class="grow"><div>${x ? 'Internet disruption detected' : 'No internet outage signals'}</div><div class="sub">${x ? `${x.events} IODA events in 24h` : 'IODA · last 24h'}</div></div></div>`); } catch { }
    if (S.sel !== c.a2) return; box.innerHTML = `<div class="list" style="margin:-16px">${rows.join('')}</div>`;
  }
  async function loadCapital(c) {
    if (c.capLat == null) { $('#c-wx', root).textContent = ''; return; }
    try { const w = await Feeds.weather(c.capLat, c.capLon, { days: 2 }); if (S.sel !== c.a2) return; const wm = Feeds.wmo(w.current.weather_code, w.current.is_day); $('#c-wx', root).innerHTML = `${icon(wm.icon, '', 14)} ${fmt.temp(w.current.temperature_2m)} · ${esc(wm.text)} · ${esc(w.timezone_abbreviation || '')}`;
      const tz = w.timezone; clearInterval(S.cTimer); const tick = () => { const n = $('#c-clock .v', root); if (!n) return clearInterval(S.cTimer); n.textContent = new Date().toLocaleTimeString(undefined, { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: !Store.get('ui.clock24') }); }; tick(); S.cTimer = setInterval(tick, 1000);
    } catch { $('#c-wx', root).textContent = 'Weather unavailable'; }
  }
  async function loadFx(c) {
    const cur = c.currencies.find((x) => x !== 'XPF') || c.currencies[0]; if (!cur || cur === 'USD') return;
    try { const fx = await Feeds.fx('USD'); const r = fx.rates[cur]; if (!r || S.sel !== c.a2) return; const home = { IN: 'INR', GB: 'GBP', JP: 'JPY' }[Store.get('loc.country')] || 'EUR'; const vsHome = fx.rates[home] ? r / fx.rates[home] : null;
      $('#c-fx', root).innerHTML = `<div class="l">Currency · live rate</div><div class="v">1 USD = ${fmt.num(r, r < 10 ? 4 : 2)} ${esc(cur)}</div><div class="s">${esc(c.currencyNames.join(', '))}${vsHome && home !== cur ? ` · 1 ${home} = ${fmt.num(vsHome, vsHome < 10 ? 4 : 2)} ${cur}` : ''}</div>`; } catch { }
  }

  // ================================================================ modes
  function setMode(m) {
    S.mode = m; Store.set('wm.view', m); S.modeSeg?.set(m);
    $('#wm-live', root).classList.toggle('hidden', m === 'countries'); $('#wm-cview', root).classList.toggle('hidden', m !== 'countries');
    $('#wm-map', root).classList.toggle('hidden', m === 'globe'); $('#wm-globe', root).classList.toggle('hidden', m !== 'globe');
    $('#wm-fit', root).classList.toggle('hidden', m === 'globe');
    if (m === 'globe' && !S.globe) { try { S.globe = initGlobe(); } catch (e) { UI.toast('WebGL globe unavailable: ' + e.message, 'bad'); } }
    if (m === 'map') setTimeout(() => S.map.invalidateSize(), 30);
    if (m === 'countries') showCountries();
  }

  App.register({
    id: 'world', title: 'World Monitor', subtitle: 'Live global situational awareness', icon: 'globe', group: 'Core',
    badge: () => (S.data.quakes ? String((S.data.quakes || []).filter((q) => q.mag >= 5).length || '') : ''),
    commands: [{ label: 'World Monitor: Country intelligence', icon: 'flag', run: () => App.go('world', { mode: 'countries' }) }, { label: 'World Monitor: 3D globe', icon: 'globe', run: () => App.go('world', { mode: 'globe' }) }],
    mount(el) {
      root = el; layout(el); initMap(); renderLayerList();
      S.modeSeg = UI.seg([['map', 'Live map', 'map'], ['globe', 'Globe', 'globe'], ['countries', 'Countries', 'flag']], Store.get('wm.view') || 'map', setMode, 'sm');
      $('#wm-mode', el).appendChild(S.modeSeg);
      $('#wm-tabs', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.feedTab = b.dataset.t; renderFeed(); } });
      $('#wm-rtabs', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.rtab = b.dataset.t; renderRight(); } });
      $('#wm-feed', el).addEventListener('click', (e) => {
        const it = e.target.closest('.fi'); if (!it) return;
        if (it.dataset.url) return openUrl(it.dataset.url);
        if (it.dataset.cc) { const b = GeoKit.countryBounds(it.dataset.cc); if (b) { setMode('map'); S.map.fitBounds(b, { padding: [40, 40], maxZoom: 6 }); } return; }
        const [la, lo] = it.dataset.ll.split(',').map(Number); if (S.mode !== 'map') setMode('map'); S.map.flyTo([la, lo], Math.max(S.map.getZoom(), 5), { duration: 1 });
        if (it.dataset.q) S.layers.quakes.eachLayer((l) => { if (l.qid === it.dataset.q) setTimeout(() => l.openPopup(), 1100); });
      });
      $('#wm-right', el).addEventListener('click', (e) => {
        const w = e.target.closest('.wire-i'); if (w) { const a = S.data.wire[+w.dataset.i]; NewsKit.read({ link: a.link, title: a.title, source: a.source, summary: a.summary, image: a.image }); return; }
        const hs = e.target.closest('.hs'); if (hs) openHotspot(S.data.hotspots[+hs.dataset.h]);
      });
      $('#wm-refresh', el).onclick = () => loadAll(true);
      $('#wm-fit', el).onclick = () => S.map.flyTo([22, 20], 2.5);
      $('#wm-iss', el).onclick = (e) => { S.followIss = !S.followIss; e.currentTarget.classList.toggle('on', S.followIss); if (S.followIss && S.data.iss) S.map.flyTo([S.data.iss.lat, S.data.iss.lon], 4); };
      const chSel = $('#wm-ch', el); const chans = NewsKit.CHANNELS.filter((c) => c.lang === 'English' || c.featured);
      chSel.innerHTML = chans.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join(''); chSel.value = Store.get('wm.liveChannel'); chSel.onchange = () => playTv(chSel.value);
      $('#wm-tv-full', el).onclick = () => { $('#wm-tv', el).innerHTML = ''; App.go('news', { tab: 'tv' }); };
      setInterval(() => { $('#wm-utc', el).textContent = new Date().toISOString().slice(11, 19) + ' UTC'; }, 1000);
      loadAll();
      setInterval(() => { if (App.current === 'world') loadAll(); }, Math.max(60, Store.get('wm.refreshSec')) * 1000);
      setInterval(async () => { if (App.current !== 'world' || !Store.get('wm.layers').iss) return; try { S.data.iss = await Feeds.iss(); drawIss(); if (S.globe && S.mode === 'globe') S.globe.refresh(); } catch { } }, 6000);
      setInterval(() => { if (App.current === 'world' && S.map.hasLayer(S.layers.flights)) loadFlights(); }, 30000);
      setMode(Store.get('wm.view') || 'map');
    },
    show(p) {
      if (p && p.mode) setMode(p.mode);
      if (S.map) setTimeout(() => S.map.invalidateSize(), 30);
      if (!$('#wm-tv iframe', root)) playTv(Store.get('wm.liveChannel'));
    },
    hide() { const f = $('#wm-tv', root); if (f) f.innerHTML = ''; },
  });
  window.WorldKit = { state: S, openCountry: (a2) => { S.sel = a2; App.go('world', { mode: 'countries' }); } };
})();
