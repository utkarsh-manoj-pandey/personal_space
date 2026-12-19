/* Maps & Navigation — search, multi-stop routing (Valhalla/OSRM), turn-by-turn, elevation, simulated navigation, isochrones, nearby, measure, saved places. */
(function () {
  'use strict';
  const S = { map: null, stops: [{}, {}], profile: 'auto', routes: [], sel: 0, avoid: { tolls: false, highways: false, ferries: false }, tab: 'route', markers: L.layerGroup(), routeLayer: L.layerGroup(), poiLayer: L.layerGroup(), savedLayer: L.layerGroup(), measure: null, nav: null, overlays: {}, ctxLatLng: null, saved: [] };
  const OVERLAYS = {
    rail: ['Railways', 'https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', '© OpenRailwayMap'], cycling: ['Cycling routes', 'https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png', '© Waymarked Trails'],
    hiking: ['Hiking trails', 'https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', '© Waymarked Trails'], sea: ['Sea marks', 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png', '© OpenSeaMap'],
  };
  const POI = [['restaurant', 'Restaurants', 'amenity=restaurant'], ['cafe', 'Cafés', 'amenity=cafe'], ['fuel', 'Fuel', 'amenity=fuel'], ['charging', 'EV charging', 'amenity=charging_station'], ['hospital', 'Hospitals', 'amenity=hospital'], ['pharmacy', 'Pharmacies', 'amenity=pharmacy'], ['atm', 'ATMs', 'amenity=atm'], ['hotel', 'Hotels', 'tourism=hotel'], ['parking', 'Parking', 'amenity=parking'], ['supermarket', 'Supermarkets', 'shop=supermarket'], ['police', 'Police', 'amenity=police'], ['attraction', 'Attractions', 'tourism=attraction'], ['toilets', 'Toilets', 'amenity=toilets'], ['bus', 'Bus stops', 'highway=bus_stop']];
  let root;

  // ---------------------------------------------------------------- helpers
  function decode(str, precision = 6) { let idx = 0, lat = 0, lng = 0; const coords = []; const f = Math.pow(10, precision); while (idx < str.length) { let b, shift = 0, res = 0; do { b = str.charCodeAt(idx++) - 63; res |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20); lat += res & 1 ? ~(res >> 1) : res >> 1; shift = res = 0; do { b = str.charCodeAt(idx++) - 63; res |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20); lng += res & 1 ? ~(res >> 1) : res >> 1; coords.push([lat / f, lng / f]); } return coords; }
  const fmtTime = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} h ${m} min` : `${Math.max(1, m)} min`; };
  const pinIcon = (label, color = 'var(--accent)') => L.divIcon({ className: '', html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.5);display:grid;place-items:center"><b style="transform:rotate(45deg);color:#fff;font:700 12px var(--font-sans)">${esc(label)}</b></div>`, iconSize: [28, 28], iconAnchor: [14, 28] });
  const MAN_ROT = { 8: 0, 22: 0, 17: 0, 9: 45, 23: 30, 10: 90, 18: 60, 20: 60, 11: 135, 12: 180, 13: 180, 14: -135, 15: -90, 19: -60, 21: -60, 16: -45, 24: -30, 25: 0 };
  const manIcon = (t) => (t === 1 || t === 2 || t === 3 ? icon('navigation') : t === 4 || t === 5 || t === 6 ? icon('flag') : t === 26 || t === 27 ? icon('rotate-cw') : t === 28 || t === 29 ? icon('ship') : `<span style="display:inline-flex;transform:rotate(${MAN_ROT[t] ?? 0}deg)">${icon('arrow-up')}</span>`);
  const label = (p) => [p.name, p.housenumber && p.street ? `${p.street} ${p.housenumber}` : p.street, p.city || p.district, p.state, p.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');
  const parseCoords = (q) => { const m = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q); if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return { lat: +m[1], lon: +m[2] }; return null; };

  async function geocode(q) {
    const c = parseCoords(q); if (c) return [{ name: fmt.coord(c.lat, c.lon), sub: 'Coordinates', lat: c.lat, lon: c.lon }];
    const ctr = S.map.getCenter();
    const j = await Net.json(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lat=${ctr.lat.toFixed(3)}&lon=${ctr.lng.toFixed(3)}&lang=en`, { ttl: 3600, timeout: 9000 });
    return j.features.map((f) => ({ name: f.properties.name || label(f.properties), sub: label({ ...f.properties, name: '' }) || f.properties.osm_value, kind: f.properties.osm_value, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], extent: f.properties.extent }));
  }
  async function reverse(lat, lon) {
    try { const j = await Net.json(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&lang=en`, { ttl: 86400, timeout: 8000 }); const p = j.features[0]?.properties; if (p) return { name: p.name || p.street || p.city || fmt.coord(lat, lon), sub: label({ ...p, name: '' }) }; } catch { }
    return { name: fmt.coord(lat, lon), sub: '' };
  }
  async function elevation(points) { const q = points.slice(0, 100); const j = await Net.json(`https://api.open-meteo.com/v1/elevation?latitude=${q.map((p) => p[0].toFixed(5)).join(',')}&longitude=${q.map((p) => p[1].toFixed(5)).join(',')}`, { ttl: 86400 * 30, timeout: 12000 }); return j.elevation; }

  // ---------------------------------------------------------------- routing
  async function route() {
    const pts = S.stops.filter((s) => s.lat != null);
    S.routeLayer.clearLayers(); drawStops();
    if (pts.length < 2) { renderRoutePanel(); return; }
    $('#rt-result', root).innerHTML = `<div class="row" style="gap:10px;padding:16px">${'<span class="spinner"></span>'} Calculating route…</div>`;
    try { S.routes = await valhalla(pts); S.engine = 'Valhalla (FOSSGIS)'; }
    catch (e) { console.warn('valhalla', e); try { S.routes = await osrm(pts); S.engine = 'OSRM (FOSSGIS)'; } catch (e2) { $('#rt-result', root).innerHTML = UI.empty('alert', 'No route found', esc(e2.message)); return; } }
    S.sel = 0; drawRoutes(); renderRoutePanel(); fitRoute(); loadElevation();
  }
  async function valhalla(pts) {
    const costing = S.profile; const co = {};
    if (costing === 'auto') co.auto = { use_tolls: S.avoid.tolls ? 0 : 0.5, use_highways: S.avoid.highways ? 0 : 1, use_ferry: S.avoid.ferries ? 0 : 0.5 };
    if (costing === 'bicycle') co.bicycle = { use_ferry: S.avoid.ferries ? 0 : 0.5, bicycle_type: 'Hybrid' };
    if (costing === 'pedestrian') co.pedestrian = { use_ferry: S.avoid.ferries ? 0 : 0.5 };
    const body = JSON.stringify({ locations: pts.map((p) => ({ lat: p.lat, lon: p.lon })), costing, costing_options: co, directions_options: { units: 'kilometers', language: 'en-US' }, alternates: pts.length === 2 ? 2 : 0 });
    const j = await Net.json('https://valhalla1.openstreetmap.de/route', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, timeout: 20000 });
    const trips = [j.trip, ...(j.alternates || []).map((a) => a.trip)];
    return trips.map((t) => {
      const coords = []; const steps = [];
      t.legs.forEach((leg) => { const shape = decode(leg.shape, 6); const off = coords.length; coords.push(...shape); leg.maneuvers.forEach((m) => steps.push({ text: m.instruction, verbal: m.verbal_pre_transition_instruction || m.instruction, type: m.type, dist: m.length, time: m.time, idx: off + m.begin_shape_index, street: (m.street_names || []).join(', ') })); });
      const names = steps.map((s) => s.street).filter(Boolean); const via = [...new Set(names)].sort((a, b) => names.filter((x) => x === b).length - names.filter((x) => x === a).length).slice(0, 2).join(', ');
      return { coords, steps, dist: t.summary.length, time: t.summary.time, via, toll: t.summary.has_toll, highway: t.summary.has_highway, ferry: t.summary.has_ferry };
    });
  }
  async function osrm(pts) {
    const prof = { auto: 'routed-car', bicycle: 'routed-bike', pedestrian: 'routed-foot' }[S.profile];
    const j = await Net.json(`https://routing.openstreetmap.de/${prof}/route/v1/driving/${pts.map((p) => `${p.lon},${p.lat}`).join(';')}?overview=full&geometries=polyline6&steps=true&alternatives=${pts.length === 2}`, { timeout: 20000 });
    if (j.code !== 'Ok') throw new Error(j.message || j.code);
    const TYPE = { 'turn:right': 10, 'turn:left': 15, 'turn:slight right': 9, 'turn:slight left': 16, 'turn:sharp right': 11, 'turn:sharp left': 14, 'turn:uturn': 12, depart: 1, arrive: 4, roundabout: 26, rotary: 26, merge: 25, 'on ramp': 18, 'off ramp': 20, fork: 23 };
    return j.routes.map((r) => { const coords = decode(r.geometry, 6); const steps = []; let idx = 0; r.legs.forEach((l) => l.steps.forEach((s) => { const key = s.maneuver.type === 'turn' || s.maneuver.type === 'end of road' || s.maneuver.type === 'continue' ? 'turn:' + (s.maneuver.modifier || 'straight') : s.maneuver.type; const text = s.maneuver.type === 'depart' ? `Head ${s.maneuver.modifier || ''} on ${s.name || 'the road'}` : s.maneuver.type === 'arrive' ? 'You have arrived' : `${(s.maneuver.modifier ? s.maneuver.modifier[0].toUpperCase() + s.maneuver.modifier.slice(1) : 'Continue')}${s.name ? ' onto ' + s.name : ''}`; steps.push({ text, verbal: text, type: TYPE[key] ?? 8, dist: s.distance / 1000, time: s.duration, idx, street: s.name }); idx += Math.max(0, s.geometry ? decode(s.geometry, 6).length - 1 : 0); })); return { coords, steps, dist: r.distance / 1000, time: r.duration, via: r.legs.map((l) => l.summary).join(', ') }; });
  }
  function drawRoutes() {
    S.routeLayer.clearLayers();
    S.routes.forEach((r, i) => { if (i === S.sel) return; const l = L.polyline(r.coords, { color: '#64748b', weight: 6, opacity: 0.55 }); l.on('click', () => { S.sel = i; drawRoutes(); renderRoutePanel(); loadElevation(); }); l.bindTooltip(`${fmtTime(r.time)} · ${fmt.dist(r.dist)}`, { sticky: true }); S.routeLayer.addLayer(l); });
    const r = S.routes[S.sel]; if (!r) return;
    S.routeLayer.addLayer(L.polyline(r.coords, { color: '#1e1b4b', weight: 10, opacity: 0.9 }));
    S.routeLayer.addLayer(L.polyline(r.coords, { color: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), weight: 6, opacity: 1 }));
    drawStops();
  }
  function drawStops() { S.markers.clearLayers(); const pts = S.stops.filter((s) => s.lat != null); S.stops.forEach((s, i) => { if (s.lat == null) return; const lab = i === 0 ? 'A' : i === S.stops.length - 1 ? 'B' : String(i); const m = L.marker([s.lat, s.lon], { icon: pinIcon(lab, i === 0 ? '#22c55e' : i === S.stops.length - 1 ? '#ef4444' : '#f59e0b'), draggable: true }); m.on('dragend', async () => { const ll = m.getLatLng(); const r = await reverse(ll.lat, ll.lng); S.stops[i] = { lat: ll.lat, lon: ll.lng, name: r.name }; renderStops(); route(); }); S.markers.addLayer(m); }); if (pts.length === 1 && !S.routes.length) S.map.flyTo([pts[0].lat, pts[0].lon], Math.max(S.map.getZoom(), 13)); }
  function fitRoute() { const r = S.routes[S.sel]; if (r) S.map.fitBounds(L.latLngBounds(r.coords), { padding: [60, 60] }); }

  function renderStops() {
    const el = $('#rt-stops', root);
    el.innerHTML = S.stops.map((s, i) => `<div class="row stop" draggable="true" data-id="${i}" style="gap:8px;margin-bottom:6px"><span style="width:22px;height:22px;border-radius:50%;flex:none;display:grid;place-items:center;font:700 11px var(--font-sans);color:#fff;background:${i === 0 ? '#22c55e' : i === S.stops.length - 1 ? '#ef4444' : '#f59e0b'}">${i === 0 ? 'A' : i === S.stops.length - 1 ? 'B' : i}</span>
      <div class="grow" style="position:relative"><input class="input sm" style="width:100%" data-stop="${i}" placeholder="${i === 0 ? 'Start — search or click map' : i === S.stops.length - 1 ? 'Destination' : 'Stop'}" value="${attr(s.name || '')}"><div class="ac menu hidden" style="position:absolute;left:0;right:0;top:30px;min-width:0"></div></div>
      ${S.stops.length > 2 ? `<button class="btn icon sm ghost" data-rm="${i}">${icon('x')}</button>` : ''}</div>`).join('');
    UI.sortable(el, '.stop', (ids) => { S.stops = ids.map((i) => S.stops[+i]); renderStops(); route(); });
  }
  function renderRoutePanel() {
    const out = $('#rt-result', root); if (!out) return;
    if (!S.routes.length) { out.innerHTML = `<div class="card-b faint" style="font-size:12.5px">Tip: right-click anywhere on the map to route from/to that point, drag markers to adjust, or type coordinates like <span class="mono">18.52, 73.85</span>.</div>`; return; }
    const r = S.routes[S.sel]; const eta = new Date(Date.now() + r.time * 1000);
    out.innerHTML = `<div style="padding:12px var(--pad);border-bottom:1px solid var(--border)">${S.routes.map((x, i) => `<div class="card ${i === S.sel ? '' : 'hoverable'}" data-alt="${i}" style="padding:10px 12px;margin-bottom:6px;${i === S.sel ? 'border-color:var(--accent-line);background:var(--accent-soft)' : ''}"><div class="row between"><b style="font-size:15px">${fmtTime(x.time)}</b><span class="mono">${fmt.dist(x.dist)}</span></div><div class="faint truncate" style="font-size:11.5px">${i === 0 ? 'Fastest · ' : ''}via ${esc(x.via || '—')}${x.toll ? ' · tolls' : ''}${x.ferry ? ' · ferry' : ''}</div></div>`).join('')}
      <div class="row" style="gap:6px;margin-top:8px"><button class="btn primary sm grow" id="nav-start">${icon('navigation')}Start navigation</button><button class="btn sm" id="rt-gpx" data-tip="Export GPX">${icon('download')}</button><button class="btn sm" id="rt-save" data-tip="Save route">${icon('bookmark')}</button></div>
      <div class="faint" style="font-size:11px;margin-top:6px">Arrive ≈ ${fmt.time(eta)} · ${esc(S.engine)}</div></div>
      <div style="padding:10px var(--pad);border-bottom:1px solid var(--border)"><div class="row between"><span class="eyebrow">Elevation profile</span><span class="faint" id="el-sum" style="font-size:11.5px"></span></div><div id="el-chart" style="height:110px"></div></div>
      <div class="list" id="rt-steps">${r.steps.map((s, i) => `<div class="li" data-step="${i}" style="padding:8px var(--pad)"><span style="color:var(--accent-2)">${manIcon(s.type)}</span><div class="grow"><div style="font-size:12.75px">${esc(s.text)}</div>${s.dist ? `<div class="sub">${fmt.dist(s.dist)} · ${fmtTime(s.time)}</div>` : ''}</div></div>`).join('')}</div>`;
    out.querySelectorAll('[data-alt]').forEach((c) => (c.onclick = () => { S.sel = +c.dataset.alt; drawRoutes(); renderRoutePanel(); loadElevation(); }));
    out.querySelectorAll('[data-step]').forEach((c) => (c.onclick = () => { const st = r.steps[+c.dataset.step]; const p = r.coords[Math.min(st.idx, r.coords.length - 1)]; S.map.flyTo(p, 16, { duration: .8 }); }));
    $('#nav-start', root).onclick = startNav; $('#rt-gpx', root).onclick = exportGpx; $('#rt-save', root).onclick = saveRoute;
  }
  async function loadElevation() {
    const r = S.routes[S.sel]; if (!r) return; const n = Math.min(100, r.coords.length); const step = (r.coords.length - 1) / (n - 1 || 1);
    const samples = Array.from({ length: n }, (_, i) => r.coords[Math.round(i * step)]);
    try {
      const el = await elevation(samples); const cum = [0]; for (let i = 1; i < samples.length; i++) cum.push(cum[i - 1] + Geo.dist(samples[i - 1][0], samples[i - 1][1], samples[i][0], samples[i][1]));
      let up = 0, down = 0; for (let i = 1; i < el.length; i++) { const d = el[i] - el[i - 1]; d > 0 ? (up += d) : (down -= d); }
      $('#el-sum', root).textContent = `↑ ${Math.round(up)} m · ↓ ${Math.round(down)} m · max ${Math.round(Math.max(...el))} m`;
      const hov = L.circleMarker([0, 0], { radius: 6, color: '#fff', fillColor: '#f59e0b', fillOpacity: 1, weight: 2 });
      Charts.line($('#el-chart', root), { labels: cum.map((d) => d), series: [{ name: 'Elevation', values: el, color: '#f59e0b', type: 'area', fmt: (v) => Math.round(v) + ' m' }], height: 110, yFmt: (v) => Math.round(v) + '', xFmt: (d, i, full) => (full ? fmt.dist(d) : fmt.dist(d)), xTicks: 4, onHover: (i) => { if (i == null) { S.routeLayer.removeLayer(hov); return; } hov.setLatLng(samples[i]); if (!S.routeLayer.hasLayer(hov)) S.routeLayer.addLayer(hov); } });
    } catch (e) { const s = $('#el-sum', root); if (s) s.textContent = 'unavailable'; }
  }
  function exportGpx() {
    const r = S.routes[S.sel]; if (!r) return;
    const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Aether Workstation" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${esc(S.stops[0].name || 'Start')} → ${esc(S.stops[S.stops.length - 1].name || 'Destination')}</name><time>${new Date().toISOString()}</time></metadata>\n${S.stops.filter((s) => s.lat != null).map((s) => `<wpt lat="${s.lat}" lon="${s.lon}"><name>${esc(s.name || '')}</name></wpt>`).join('\n')}\n<trk><name>Route</name><trkseg>\n${r.coords.map((c) => `<trkpt lat="${c[0].toFixed(6)}" lon="${c[1].toFixed(6)}"/>`).join('\n')}\n</trkseg></trk>\n</gpx>`;
    api('saveTextAs', 'route.gpx', 'GPX (*.gpx)', gpx).then((x) => x && x.path && UI.toast('Saved ' + basename(x.path), 'ok'));
  }
  async function saveRoute() { const r = S.routes[S.sel]; const name = await UI.prompt('Route name', `${S.stops[0].name || 'Start'} → ${S.stops[S.stops.length - 1].name || 'Destination'}`); if (!name) return; await Coll.put('maps.routes', { name, stops: S.stops, profile: S.profile, dist: r.dist, time: r.time, saved: Date.now() }); UI.toast('Route saved', 'ok'); if (S.tab === 'saved') savedTab(); }

  // ---------------------------------------------------------------- navigation simulation
  function startNav() {
    const r = S.routes[S.sel]; if (!r) return; stopNav();
    const cum = [0]; for (let i = 1; i < r.coords.length; i++) cum.push(cum[i - 1] + Geo.dist(...r.coords[i - 1], ...r.coords[i]));
    const banner = h(`<div class="glass" style="position:absolute;left:50%;top:14px;transform:translateX(-50%);z-index:800;border-radius:16px;padding:12px 16px;min-width:420px;box-shadow:var(--shadow-lg)"><div class="row" style="gap:14px"><div id="nv-ic" style="width:46px;height:46px;border-radius:12px;background:var(--accent);display:grid;place-items:center;color:#fff"></div><div class="grow"><div id="nv-d" style="font-size:22px;font-weight:700"></div><div id="nv-t" class="text2"></div></div><div style="text-align:right"><div id="nv-eta" class="mono" style="font-weight:600"></div><div id="nv-rem" class="faint" style="font-size:12px"></div></div></div>
      <div class="row" style="gap:8px;margin-top:10px"><span class="faint" style="font-size:11.5px">Sim speed</span><input type="range" id="nv-sp" min="1" max="40" value="8" style="flex:1"><button class="btn sm" id="nv-voice">${icon('volume')}</button><button class="btn sm" id="nv-pause">${icon('pause')}</button><button class="btn sm danger" id="nv-stop">${icon('x')}End</button></div></div>`);
    $('.mp-center', root).appendChild(banner);
    const car = L.marker(r.coords[0], { icon: L.divIcon({ className: '', html: `<div id="nv-car" style="width:34px;height:34px;border-radius:50%;background:var(--accent);border:3px solid #fff;box-shadow:0 0 0 6px var(--accent-soft),0 6px 16px rgba(0,0,0,.5);display:grid;place-items:center;color:#fff">${icon('navigation', '', 16)}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] }), zIndexOffset: 2000 }).addTo(S.map);
    const done = L.polyline([], { color: '#64748b', weight: 7, opacity: 0.9 }).addTo(S.map);
    S.map.setView(r.coords[0], 16);
    const nav = (S.nav = { pos: 0, paused: false, voice: 'speechSynthesis' in window, spoken: new Set(), car, done, banner, last: performance.now() });
    const speed = () => +banner.querySelector('#nv-sp').value * (S.profile === 'auto' ? 13.9 : S.profile === 'bicycle' ? 4.5 : 1.4) / 1000; // km per sim-second
    banner.querySelector('#nv-stop').onclick = stopNav;
    banner.querySelector('#nv-pause').onclick = (e) => { nav.paused = !nav.paused; e.currentTarget.innerHTML = icon(nav.paused ? 'play' : 'pause'); };
    banner.querySelector('#nv-voice').onclick = (e) => { nav.voice = !nav.voice; e.currentTarget.innerHTML = icon(nav.voice ? 'volume' : 'volume-x'); };
    const say = (t) => { if (!nav.voice || !window.speechSynthesis) return; try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(t)); } catch { } };
    const tick = (now) => {
      if (S.nav !== nav) return; requestAnimationFrame(tick);
      const dt = Math.min(0.2, (now - nav.last) / 1000); nav.last = now; if (nav.paused) return;
      nav.pos = Math.min(cum[cum.length - 1], nav.pos + speed() * dt);
      let i = cum.findIndex((c) => c >= nav.pos); if (i <= 0) i = 1; const seg = cum[i] - cum[i - 1] || 1; const t = (nav.pos - cum[i - 1]) / seg;
      const a = r.coords[i - 1], b = r.coords[i]; const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      car.setLatLng(p); const el = document.getElementById('nv-car'); if (el) el.style.transform = `rotate(${Geo.bearing(a[0], a[1], b[0], b[1]) - 45}deg)`;
      done.setLatLngs(r.coords.slice(0, i).concat([p])); S.map.panTo(p, { animate: false });
      const nextIdx = r.steps.findIndex((s) => s.idx > i - 1); const st = r.steps[nextIdx >= 0 ? nextIdx : r.steps.length - 1];
      const distTo = Math.max(0, cum[Math.min(st.idx, cum.length - 1)] - nav.pos); const remain = cum[cum.length - 1] - nav.pos; const remT = r.time * (remain / (r.dist || 1));
      banner.querySelector('#nv-ic').innerHTML = manIcon(st.type).replace('class="i ', 'class="i ').replace('<svg', '<svg style="width:26px;height:26px"');
      banner.querySelector('#nv-d').textContent = fmt.dist(distTo); banner.querySelector('#nv-t').textContent = st.text;
      banner.querySelector('#nv-eta').textContent = fmt.time(new Date(Date.now() + remT * 1000)); banner.querySelector('#nv-rem').textContent = `${fmt.dist(remain)} · ${fmtTime(remT)}`;
      const key = nextIdx + ':' + (distTo < 0.05 ? 'now' : distTo < 0.4 ? 'soon' : '');
      if (distTo < 0.4 && !nav.spoken.has(key)) { nav.spoken.add(key); say(distTo < 0.05 ? st.text : `In ${fmt.dist(distTo)}, ${st.verbal}`); }
      if (remain <= 0.001) { say('You have arrived at your destination'); UI.toast('Arrived at destination', 'ok'); stopNav(); }
    };
    say(r.steps[0]?.verbal || 'Starting navigation'); requestAnimationFrame(tick);
  }
  function stopNav() { const n = S.nav; if (!n) return; S.nav = null; n.car.remove(); n.done.remove(); n.banner.remove(); try { speechSynthesis.cancel(); } catch { } }

  // ---------------------------------------------------------------- tabs
  function routeTab() {
    $('#mp-panel', root).innerHTML = `<div style="padding:12px var(--pad);border-bottom:1px solid var(--border)"><div id="rt-prof" style="margin-bottom:10px"></div><div id="rt-stops"></div>
      <div class="row" style="gap:6px;margin-top:4px"><button class="btn sm" id="rt-add">${icon('plus')}Add stop</button><button class="btn sm" id="rt-swap">${icon('sort')}Reverse</button><button class="btn sm" id="rt-me">${icon('locate')}From my location</button><button class="btn icon sm ghost" id="rt-clear" data-tip="Clear">${icon('trash')}</button></div>
      <div class="row wrap" style="gap:12px;margin-top:10px;font-size:12px">${['tolls', 'highways', 'ferries'].map((k) => `<label class="row" style="gap:6px"><input type="checkbox" class="cb" data-avoid="${k}" ${S.avoid[k] ? 'checked' : ''}>Avoid ${k}</label>`).join('')}</div></div><div id="rt-result" class="scroll grow"></div>`;
    $('#rt-prof', root).appendChild(UI.seg([['auto', 'Drive', 'car'], ['bicycle', 'Cycle', 'bike'], ['pedestrian', 'Walk', 'walk']], S.profile, (v) => { S.profile = v; route(); }));
    renderStops(); renderRoutePanel();
    const st = $('#rt-stops', root);
    st.addEventListener('input', debounce(async (e) => {
      const inp = e.target.closest('[data-stop]'); if (!inp) return; const ac = inp.nextElementSibling; const q = inp.value.trim(); if (q.length < 2) { ac.classList.add('hidden'); return; }
      try { const res = await geocode(q); ac.innerHTML = res.map((r, i) => `<div class="mi" data-i="${i}" style="height:auto;padding:6px 10px;align-items:flex-start">${icon('map-pin')}<div class="grow" style="min-width:0"><div class="truncate" style="color:var(--text)">${esc(r.name)}</div><div class="truncate faint" style="font-size:11.5px">${esc(r.sub || '')}</div></div></div>`).join(''); ac.classList.toggle('hidden', !res.length); ac._res = res; } catch { }
    }, 250));
    st.addEventListener('click', (e) => { const mi = e.target.closest('.mi'); if (mi) { const ac = mi.closest('.ac'); const r = ac._res[+mi.dataset.i]; const i = +ac.previousElementSibling.dataset.stop; S.stops[i] = { lat: r.lat, lon: r.lon, name: r.name }; ac.classList.add('hidden'); renderStops(); route(); } const rm = e.target.closest('[data-rm]'); if (rm) { S.stops.splice(+rm.dataset.rm, 1); renderStops(); route(); } });
    st.addEventListener('keydown', async (e) => { if (e.key === 'Enter') { const inp = e.target.closest('[data-stop]'); const r = (await geocode(inp.value))[0]; if (r) { S.stops[+inp.dataset.stop] = { lat: r.lat, lon: r.lon, name: r.name }; renderStops(); route(); } } });
    $('#rt-add', root).onclick = () => { S.stops.splice(S.stops.length - 1, 0, {}); renderStops(); };
    $('#rt-swap', root).onclick = () => { S.stops.reverse(); renderStops(); route(); };
    $('#rt-clear', root).onclick = () => { S.stops = [{}, {}]; S.routes = []; S.routeLayer.clearLayers(); S.markers.clearLayers(); stopNav(); renderStops(); renderRoutePanel(); };
    $('#rt-me', root).onclick = async () => { const p = await myLocation(); S.stops[0] = { lat: p.lat, lon: p.lon, name: p.name || 'My location' }; renderStops(); route(); };
    $$('[data-avoid]', root).forEach((c) => (c.onchange = () => { S.avoid[c.dataset.avoid] = c.checked; route(); }));
  }
  function searchTab() {
    $('#mp-panel', root).innerHTML = `<div style="padding:12px var(--pad);border-bottom:1px solid var(--border)"><div class="input-icon">${icon('search')}<input class="input" id="sr-q" placeholder="Search places, addresses, coordinates…" autofocus></div>
      <div class="eyebrow" style="margin:12px 0 6px">Nearby</div><div class="row wrap" style="gap:6px">${POI.map(([k, l]) => `<span class="chip" data-poi="${k}" style="height:24px;font-size:11.5px">${esc(l)}</span>`).join('')}</div></div><div id="sr-res" class="scroll grow"></div>`;
    const q = $('#sr-q', root);
    q.addEventListener('input', debounce(async () => { if (q.value.trim().length < 2) return; const res = await geocode(q.value).catch(() => []); showResults(res); }, 280));
    $$('[data-poi]', root).forEach((c) => (c.onclick = () => { $$('[data-poi]', root).forEach((x) => x.classList.toggle('on', x === c)); nearby(c.dataset.poi); }));
  }
  function showResults(res, nearbyMode = false) {
    const box = $('#sr-res', root); if (!box) return; const ctr = S.map.getCenter();
    box.innerHTML = res.length ? `<div class="list">${res.map((r, i) => `<div class="li" data-r="${i}">${icon(nearbyMode ? 'map-pin' : 'search', 'faint')}<div class="grow" style="min-width:0"><div class="truncate" style="font-weight:540">${esc(r.name)}</div><div class="sub truncate">${esc(r.sub || '')}</div></div><span class="faint mono" style="font-size:11px">${fmt.dist(Geo.dist(ctr.lat, ctr.lng, r.lat, r.lon))}</span></div>`).join('')}</div>` : UI.empty('search', 'No results');
    box.querySelectorAll('[data-r]').forEach((li) => (li.onclick = () => placeCard(res[+li.dataset.r])));
  }
  async function nearby(kind) {
    const [, lab, tag] = POI.find((p) => p[0] === kind); const ctr = S.map.getCenter(); const rad = Math.min(5000, Math.max(800, 40000000 / Math.pow(2, S.map.getZoom())));
    $('#sr-res', root).innerHTML = UI.skel(6, 40); S.poiLayer.clearLayers();
    const [k, v] = tag.split('='); const ql = `[out:json][timeout:20];(node(around:${Math.round(rad)},${ctr.lat},${ctr.lng})["${k}"="${v}"];way(around:${Math.round(rad)},${ctr.lat},${ctr.lng})["${k}"="${v}"];);out center 60;`;
    let j; for (const ep of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']) { try { j = await Net.json(ep, { method: 'POST', body: 'data=' + encodeURIComponent(ql), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 25000, retries: 0 }); break; } catch { } }
    if (!j) { $('#sr-res', root).innerHTML = UI.empty('wifi-off', 'Overpass API unavailable', 'Try again in a moment.'); return; }
    const res = j.elements.map((e) => ({ name: e.tags?.name || e.tags?.brand || lab.replace(/s$/, ''), sub: [e.tags?.['addr:street'], e.tags?.opening_hours ? '⏱ ' + e.tags.opening_hours : '', e.tags?.cuisine].filter(Boolean).join(' · '), lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, tags: e.tags })).filter((r) => r.lat).sort((a, b) => Geo.dist(ctr.lat, ctr.lng, a.lat, a.lon) - Geo.dist(ctr.lat, ctr.lng, b.lat, b.lon));
    res.forEach((r) => S.poiLayer.addLayer(L.circleMarker([r.lat, r.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: '#ec4899', fillOpacity: .9 }).bindTooltip(esc(r.name)).on('click', () => placeCard(r))));
    showResults(res, true);
  }
  async function placeCard(r) {
    S.poiLayer.eachLayer(() => { }); if (S.place) S.place.remove();
    S.place = L.marker([r.lat, r.lon], { icon: pinIcon('•', '#ec4899') }).addTo(S.map);
    if (r.extent) S.map.fitBounds([[r.extent[1], r.extent[0]], [r.extent[3], r.extent[2]]], { maxZoom: 16 }); else S.map.flyTo([r.lat, r.lon], Math.max(S.map.getZoom(), 15), { duration: .8 });
    const box = $('#mp-card', root); box.classList.remove('hidden');
    box.innerHTML = `<div class="row between"><div style="min-width:0"><div class="h3 truncate" style="font-size:15px">${esc(r.name)}</div><div class="faint truncate" style="font-size:12px">${esc(r.sub || '')}</div></div><button class="btn icon sm ghost" id="pc-x">${icon('x')}</button></div>
      <div class="kv" style="margin:10px 0"><span>Coordinates</span><span class="mono">${r.lat.toFixed(5)}, ${r.lon.toFixed(5)}</span><span>DMS</span><span class="mono">${fmt.dms(r.lat, 'N', 'S')} ${fmt.dms(r.lon, 'E', 'W')}</span><span>Elevation</span><span id="pc-el">…</span>${r.tags?.phone ? `<span>Phone</span><span>${esc(r.tags.phone)}</span>` : ''}${r.tags?.website ? `<span>Website</span><span class="truncate"><a href="#" id="pc-web">${esc(r.tags.website)}</a></span>` : ''}</div>
      <div class="row wrap" style="gap:6px"><button class="btn sm primary" id="pc-to">${icon('navigation')}Directions</button><button class="btn sm" id="pc-from">From here</button><button class="btn sm" id="pc-save">${icon('star')}Save</button><button class="btn sm" id="pc-wx">${icon('cloud-sun')}Weather</button><button class="btn sm" id="pc-iso">${icon('target')}Reach</button><button class="btn icon sm" id="pc-copy" data-tip="Copy">${icon('copy')}</button></div>`;
    elevation([[r.lat, r.lon]]).then((e) => ($('#pc-el', root).textContent = Math.round(e[0]) + ' m')).catch(() => ($('#pc-el', root).textContent = '—'));
    $('#pc-x', root).onclick = () => { box.classList.add('hidden'); S.place?.remove(); };
    $('#pc-to', root).onclick = async () => { if (S.stops[0].lat == null) { const me = await myLocation(); S.stops[0] = { lat: me.lat, lon: me.lon, name: 'My location' }; } S.stops[S.stops.length - 1] = { lat: r.lat, lon: r.lon, name: r.name }; setTab('route'); route(); };
    $('#pc-from', root).onclick = () => { S.stops[0] = { lat: r.lat, lon: r.lon, name: r.name }; setTab('route'); route(); };
    $('#pc-save', root).onclick = async () => { await api('addWaypoint', r.name, r.lat, r.lon, 'Favorite', r.sub || ''); UI.toast('Saved place', 'ok'); loadSaved(); };
    $('#pc-wx', root).onclick = () => App.go('weather', { lat: r.lat, lon: r.lon, name: r.name });
    $('#pc-iso', root).onclick = () => isochrone(r.lat, r.lon);
    $('#pc-copy', root).onclick = () => { copyText(`${r.lat.toFixed(6)}, ${r.lon.toFixed(6)}`); UI.toast('Coordinates copied', 'ok'); };
    if (r.tags?.website) $('#pc-web', root).onclick = (e) => { e.preventDefault(); App.go('browser', { url: r.tags.website }); };
  }
  async function isochrone(lat, lon) {
    UI.toast('Computing reachable area…', 'info');
    try {
      const j = await Net.json('https://valhalla1.openstreetmap.de/isochrone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ locations: [{ lat, lon }], costing: S.profile, contours: [{ time: 10, color: '22c55e' }, { time: 20, color: 'f59e0b' }, { time: 30, color: 'ef4444' }], polygons: true }), timeout: 25000 });
      if (S.iso) S.iso.remove();
      S.iso = L.geoJSON(j, { style: (f) => ({ color: f.properties.color, weight: 1.5, fillColor: f.properties.fillColor || f.properties.color, fillOpacity: 0.12 }), onEachFeature: (f, l) => l.bindTooltip(`${f.properties.contour} min by ${{ auto: 'car', bicycle: 'bike', pedestrian: 'foot' }[S.profile]}`, { sticky: true }) }).addTo(S.map);
      S.map.fitBounds(S.iso.getBounds(), { padding: [30, 30] });
      UI.toast('Showing 10 / 20 / 30 minute reach. Right-click → Clear overlays to remove.', 'ok');
    } catch (e) { UI.toast('Isochrone failed: ' + e.message, 'bad'); }
  }
  async function loadSaved() { S.saved = await api('listWaypoints').catch(() => []); S.savedLayer.clearLayers(); S.saved.forEach((w) => S.savedLayer.addLayer(L.marker([w.latitude, w.longitude], { icon: L.divIcon({ className: '', html: `<div style="color:#f59e0b;filter:drop-shadow(0 2px 4px #000)">${icon('star', '', 20)}</div>`, iconSize: [20, 20], iconAnchor: [10, 10] }) }).bindTooltip(esc(w.name)).on('click', () => placeCard({ name: w.name, sub: w.notes || w.category, lat: w.latitude, lon: w.longitude })))); if (S.tab === 'saved') savedTab(); }
  async function savedTab() {
    const routes = await Coll.list('maps.routes');
    $('#mp-panel', root).innerHTML = `<div class="toolbar"><b>Saved places</b><div class="grow"></div><button class="btn sm" id="sv-gpx">GPX</button><button class="btn sm" id="sv-kml">KML</button></div><div class="scroll grow"><div class="list">${S.saved.map((w) => `<div class="li" data-w="${w.id}">${icon('star', 'warn')}<div class="grow" style="min-width:0"><div class="truncate">${esc(w.name)}</div><div class="sub truncate">${esc(w.category)} · ${w.latitude.toFixed(4)}, ${w.longitude.toFixed(4)}</div></div><button class="btn icon sm ghost" data-del="${w.id}">${icon('trash')}</button></div>`).join('') || '<div class="card-b faint">No saved places. Search a place and press Save, or right-click the map.</div>'}</div>
      <div class="eyebrow" style="padding:14px var(--pad) 6px">Saved routes</div><div class="list">${routes.map((r) => `<div class="li" data-route="${r.id}">${icon('route', 'accent')}<div class="grow" style="min-width:0"><div class="truncate">${esc(r.name)}</div><div class="sub">${fmt.dist(r.dist)} · ${fmtTime(r.time)} · ${esc(r.profile)}</div></div><button class="btn icon sm ghost" data-delr="${r.id}">${icon('trash')}</button></div>`).join('') || '<div class="card-b faint">No saved routes.</div>'}</div></div>`;
    const p = $('#mp-panel', root);
    p.onclick = async (e) => {
      const d = e.target.closest('[data-del]'); if (d) { e.stopPropagation(); await api('deleteWaypoint', +d.dataset.del); loadSaved(); return; }
      const dr = e.target.closest('[data-delr]'); if (dr) { e.stopPropagation(); await Coll.del('maps.routes', dr.dataset.delr); savedTab(); return; }
      const w = e.target.closest('[data-w]'); if (w) { const x = S.saved.find((y) => y.id === +w.dataset.w); placeCard({ name: x.name, sub: x.notes, lat: x.latitude, lon: x.longitude }); }
      const r = e.target.closest('[data-route]'); if (r) { const x = routes.find((y) => y.id === r.dataset.route); S.stops = x.stops; S.profile = x.profile; setTab('route'); route(); }
    };
    $('#sv-gpx', root).onclick = async () => { const x = await api('exportWaypointsGpx'); api('saveTextAs', 'places.gpx', 'GPX (*.gpx)', typeof x === 'string' ? x : x.gpx || JSON.stringify(x)); };
    $('#sv-kml', root).onclick = async () => { const x = await api('exportWaypointsKml'); api('saveTextAs', 'places.kml', 'KML (*.kml)', typeof x === 'string' ? x : x.kml || JSON.stringify(x)); };
  }
  function measureTab() {
    $('#mp-panel', root).innerHTML = `<div class="card-b"><div class="h3" style="margin-bottom:6px">Measure distance & area</div><p class="faint" style="font-size:12.5px;margin:0 0 10px">Click on the map to add points. Double-click to finish. Closing the shape on the first point measures area.</p><div class="row" style="gap:6px"><button class="btn sm primary" id="ms-start">${icon('ruler')}Start measuring</button><button class="btn sm" id="ms-clear">${icon('trash')}Clear</button></div><div id="ms-out" style="margin-top:14px"></div></div>`;
    $('#ms-start', root).onclick = () => { measureClear(); S.measure = { pts: [], line: L.polyline([], { color: '#f59e0b', weight: 3, dashArray: '6 6' }).addTo(S.map), marks: L.layerGroup().addTo(S.map) }; S.map.getContainer().style.cursor = 'crosshair'; };
    $('#ms-clear', root).onclick = measureClear;
  }
  function measureClear() { if (S.measure) { S.measure.line.remove(); S.measure.marks.remove(); S.measure.poly?.remove(); } S.measure = null; S.map.getContainer().style.cursor = ''; const o = $('#ms-out', root); if (o) o.innerHTML = ''; }
  function measureUpdate() {
    const m = S.measure; m.line.setLatLngs(m.pts); let tot = 0; const segs = []; for (let i = 1; i < m.pts.length; i++) { const d = Geo.dist(m.pts[i - 1][0], m.pts[i - 1][1], m.pts[i][0], m.pts[i][1]); tot += d; segs.push(d); }
    let area = null; if (m.closed && m.pts.length > 3) { const R = 6371008.8; let s = 0; const P = m.pts; for (let i = 0; i < P.length - 1; i++) s += Geo.rad(P[i + 1][1] - P[i][1]) * (2 + Math.sin(Geo.rad(P[i][0])) + Math.sin(Geo.rad(P[i + 1][0]))); area = Math.abs(s * R * R / 2); }
    $('#ms-out', root).innerHTML = `<div class="stat"><div class="v">${fmt.dist(tot)}</div><div class="l">${m.pts.length} points${area != null ? ` · area ${area > 1e6 ? fmt.num(area / 1e6, 2) + ' km²' : fmt.num(area, 0) + ' m²'}` : ''}</div></div><div class="list" style="margin-top:10px">${segs.map((d, i) => `<div class="row between" style="font-size:12px;padding:4px 0;border-bottom:1px solid var(--border)"><span class="faint">Segment ${i + 1}</span><span class="mono">${fmt.dist(d)}</span></div>`).join('')}</div>`;
  }
  async function myLocation() {
    const ip = () => App.location();
    if (!navigator.geolocation) return ip();
    return new Promise((res) => { let done = false; setTimeout(() => { if (!done) { done = true; ip().then(res); } }, 5000); navigator.geolocation.getCurrentPosition((p) => { if (done) return; done = true; res({ lat: p.coords.latitude, lon: p.coords.longitude, name: 'My location', acc: p.coords.accuracy }); }, () => { if (!done) { done = true; ip().then(res); } }, { timeout: 4500 }); });
  }
  function setTab(t) { S.tab = t; S.tabSeg?.set(t); ({ route: routeTab, search: searchTab, saved: savedTab, measure: measureTab })[t](); if (t !== 'measure') measureClear(); }

  App.register({
    id: 'maps', title: 'Maps & Navigation', navTitle: 'Maps', subtitle: 'Routing · turn-by-turn · places', icon: 'map', group: 'Core',
    commands: [{ label: 'Maps: Get directions', icon: 'route', run: () => App.go('maps', { tab: 'route' }) }, { label: 'Maps: Find nearby places', icon: 'map-pin', run: () => App.go('maps', { tab: 'search' }) }],
    async mount(el) {
      root = el;
      el.innerHTML = `<style>.mp-coords{position:absolute;left:12px;bottom:28px;z-index:600;padding:5px 10px;border-radius:9px;font:500 11.5px var(--font-mono)}.mp-tools{position:absolute;right:12px;top:12px;z-index:600;display:flex;flex-direction:column;gap:6px}.mp-card{position:absolute;left:12px;top:12px;z-index:650;width:380px;padding:14px;border-radius:16px;box-shadow:var(--shadow-lg)}</style>
        <div class="split" style="grid-template-columns:390px minmax(0,1fr)"><div class="panel-col"><div class="toolbar" id="mp-tabs"></div><div id="mp-panel" class="col grow" style="min-height:0"></div></div>
        <div class="mp-center" style="position:relative;min-width:0"><div id="mp-map" style="position:absolute;inset:0"></div>
        <div class="mp-card glass hidden" id="mp-card"></div>
        <div class="mp-tools"><button class="btn icon glass" id="mt-layers" data-tip="Map style & overlays" data-tip-pos="left">${icon('layers')}</button><button class="btn icon glass" id="mt-loc" data-tip="My location" data-tip-pos="left">${icon('locate')}</button><button class="btn icon glass" id="mt-full" data-tip="Fullscreen map" data-tip-pos="left">${icon('maximize')}</button></div>
        <div class="mp-coords glass" id="mp-coords">Hover the map for coordinates · right-click for actions</div></div></div>`;
      const last = Store.get('maps.lastView');
      const loc = last ? null : await App.location().catch(() => null);
      S.map = GeoKit.createMap($('#mp-map', el), { center: last ? [last.lat, last.lon] : loc ? [loc.lat, loc.lon] : [20, 0], zoom: last ? last.z : loc ? 11 : 3, minZoom: 2 });
      [S.savedLayer, S.routeLayer, S.markers, S.poiLayer].forEach((l) => l.addTo(S.map));
      S.tabSeg = UI.seg([['route', 'Directions', 'route'], ['search', 'Explore', 'search'], ['saved', 'Saved', 'star'], ['measure', 'Measure', 'ruler']], 'route', setTab, 'sm');
      $('#mp-tabs', el).appendChild(S.tabSeg);
      S.map.on('mousemove', throttle((e) => { $('#mp-coords', el).textContent = `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}  ·  ${fmt.dms(e.latlng.lat, 'N', 'S')} ${fmt.dms(((e.latlng.lng + 540) % 360) - 180, 'E', 'W')}  ·  z${S.map.getZoom().toFixed(1)}`; }, 60));
      S.map.on('moveend', debounce(() => { const c = S.map.getCenter(); Store.set('maps.lastView', { lat: +c.lat.toFixed(5), lon: +c.lng.toFixed(5), z: S.map.getZoom() }); }, 1500));
      S.map.on('click', async (e) => {
        if (S.measure) { const m = S.measure; const p = [e.latlng.lat, e.latlng.lng]; if (m.pts.length > 2 && S.map.distance(e.latlng, m.pts[0]) < 30 * Math.pow(2, 18 - S.map.getZoom())) { m.pts.push(m.pts[0]); m.closed = true; m.poly = L.polygon(m.pts, { color: '#f59e0b', weight: 1, fillOpacity: 0.12 }).addTo(S.map); S.map.getContainer().style.cursor = ''; } else m.pts.push(p); m.marks.addLayer(L.circleMarker(p, { radius: 4, color: '#f59e0b', fillColor: '#fff', fillOpacity: 1 })); measureUpdate(); return; }
        if (S.tab === 'route') { const empty = S.stops.findIndex((s) => s.lat == null); if (empty >= 0) { const r = await reverse(e.latlng.lat, e.latlng.lng); S.stops[empty] = { lat: e.latlng.lat, lon: e.latlng.lng, name: r.name }; renderStops(); route(); } }
      });
      S.map.on('dblclick', (e) => { if (S.measure) { L.DomEvent.stop(e); S.map.getContainer().style.cursor = ''; S.measure.done = true; } });
      S.map.on('contextmenu', async (e) => {
        const ll = e.latlng; const p = { lat: ll.lat, lon: ll.lng };
        UI.menu(e.originalEvent.clientX, e.originalEvent.clientY, [
          { label: 'Directions from here', icon: 'navigation', fn: async () => { const r = await reverse(p.lat, p.lon); S.stops[0] = { ...p, name: r.name }; setTab('route'); route(); } },
          { label: 'Directions to here', icon: 'flag', fn: async () => { const r = await reverse(p.lat, p.lon); S.stops[S.stops.length - 1] = { ...p, name: r.name }; setTab('route'); route(); } },
          { label: 'Add as stop', icon: 'plus', fn: async () => { const r = await reverse(p.lat, p.lon); S.stops.splice(S.stops.length - 1, 0, { ...p, name: r.name }); setTab('route'); route(); } },
          '-', { label: "What's here?", icon: 'info', fn: async () => { const r = await reverse(p.lat, p.lon); placeCard({ ...r, ...p }); } },
          { label: 'Reachable in 10/20/30 min', icon: 'target', fn: () => isochrone(p.lat, p.lon) },
          { label: 'Weather here', icon: 'cloud-sun', fn: () => App.go('weather', { lat: p.lat, lon: p.lon }) },
          { label: 'Save place', icon: 'star', fn: async () => { const r = await reverse(p.lat, p.lon); const n = await UI.prompt('Place name', r.name); if (n) { await api('addWaypoint', n, p.lat, p.lon, 'Favorite', r.sub || ''); loadSaved(); UI.toast('Saved', 'ok'); } } },
          { label: 'Copy coordinates', icon: 'copy', fn: () => { copyText(`${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`); UI.toast('Copied', 'ok'); } },
          '-', { label: 'Clear overlays', icon: 'trash', fn: () => { S.iso?.remove(); S.poiLayer.clearLayers(); S.place?.remove(); } },
        ]);
      });
      $('#mt-loc', el).onclick = async () => { const p = await myLocation(); S.map.flyTo([p.lat, p.lon], 14); L.circleMarker([p.lat, p.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#3b82f6', fillOpacity: 1 }).addTo(S.map).bindTooltip(p.acc ? `Accuracy ±${Math.round(p.acc)} m` : 'Approximate (IP-based)').openTooltip(); };
      $('#mt-full', el).onclick = () => { const pc = el.querySelector('.panel-col'); pc.classList.toggle('hidden'); el.querySelector('.split').style.gridTemplateColumns = pc.classList.contains('hidden') ? 'minmax(0,1fr)' : '390px minmax(0,1fr)'; setTimeout(() => S.map.invalidateSize(), 50); };
      $('#mt-layers', el).onclick = (e) => {
        const cur = S.map.currentBase();
        UI.menuAt(e.currentTarget, [...Object.entries(GeoKit.BASES).map(([k, b]) => ({ label: b.name, icon: k === 'dark' ? 'moon' : k === 'satellite' || k === 'hybrid' ? 'globe' : 'map', checked: k === cur, fn: () => { S.map.setBase(k); Store.set('maps.base', k); } })), '-',
          ...Object.entries(OVERLAYS).map(([k, [n, url, a]]) => ({ label: n, icon: 'layers', checked: !!(S.overlays[k] && S.map.hasLayer(S.overlays[k])), fn: () => { S.overlays[k] = S.overlays[k] || L.tileLayer(url, { attribution: a, maxZoom: 19, subdomains: 'abc', opacity: .9 }); S.map.hasLayer(S.overlays[k]) ? S.map.removeLayer(S.overlays[k]) : S.overlays[k].addTo(S.map); } })),
          { label: 'Rain radar (RainViewer)', icon: 'cloud-rain', checked: !!(S.radar && S.map.hasLayer(S.radar)), fn: async () => { if (S.radar && S.map.hasLayer(S.radar)) { S.map.removeLayer(S.radar); return; } const j = await Net.json('https://api.rainviewer.com/public/weather-maps.json', { ttl: 300 }); const f = j.radar.past[j.radar.past.length - 1]; S.radar = L.tileLayer(`${j.host}${f.path}/256/{z}/{x}/{y}/4/1_1.png`, { opacity: .7, maxNativeZoom: 7, maxZoom: 19 }).addTo(S.map); } },
        ]);
      };
      setTab('route'); loadSaved();
    },
    show(p) {
      setTimeout(() => S.map && S.map.invalidateSize(), 40);
      if (p && p.tab) setTab(p.tab);
      if (p && p.lat != null) { S.map.flyTo([p.lat, p.lon], 14); placeCard({ name: p.name || fmt.coord(p.lat, p.lon), sub: p.sub || '', lat: p.lat, lon: p.lon }); }
    },
    hide() { if (S.nav) S.nav.paused = true; },
  });
})();
