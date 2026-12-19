/* Weather — animated live sky, nowcast, interactive hourly charts, 10-day outlook, detail tiles, AQI, radar. Data: Open-Meteo + RainViewer (key-less). */
(function () {
  'use strict';
  const S = { locs: [], active: 0, w: null, air: null, metric: 'temp', day: null, radar: null, scene: null };
  let root;

  // ================================================================ animated sky scene
  function Scene(canvas) {
    const g = canvas.getContext('2d'); let st = { code: 0, isDay: 1, cloud: 0, wind: 5, sunT: 0.5, moon: 0.5 }; let parts = [], clouds = [], stars = [], flash = 0, raf = 0, t0 = performance.now();
    const resize = () => { const d = devicePixelRatio || 1; canvas.width = canvas.clientWidth * d; canvas.height = canvas.clientHeight * d; g.setTransform(d, 0, 0, d, 0, 0); };
    const kind = () => { const c = st.code; return c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : (c >= 51 && c <= 67) || (c >= 80 && c <= 82) ? 'rain' : c === 45 || c === 48 ? 'fog' : 'clear'; };
    const intensity = () => { const c = st.code; return [55, 65, 67, 75, 82, 86, 99].includes(c) ? 1 : [53, 63, 73, 81, 96].includes(c) ? 0.65 : 0.35; };
    function seed() {
      const W = canvas.clientWidth, H = canvas.clientHeight; const k = kind();
      const n = k === 'rain' || k === 'storm' ? Math.round(260 * intensity()) : k === 'snow' ? Math.round(170 * intensity()) : 0;
      parts = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, v: k === 'snow' ? 0.4 + Math.random() * 0.8 : 9 + Math.random() * 7, r: k === 'snow' ? 1 + Math.random() * 2.4 : 0, l: 10 + Math.random() * 14, ph: Math.random() * 6 }));
      const nc = Math.round(3 + (st.cloud / 100) * 14); clouds = Array.from({ length: nc }, (_, i) => ({ x: Math.random() * W * 1.4 - W * 0.2, y: 10 + Math.random() * H * 0.45, s: 60 + Math.random() * 120, a: 0.25 + Math.random() * 0.45, v: 0.05 + Math.random() * 0.15 }));
      stars = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.75, r: Math.random() * 1.3, p: Math.random() * 6 }));
    }
    function sky(W, H) {
      const k = kind(); const dim = Math.min(1, st.cloud / 100 * 0.85 + (k !== 'clear' ? 0.35 : 0));
      const low = st.isDay ? Math.max(0, 1 - Math.sin(Math.PI * st.sunT) * 2.2) : 0; // golden hour weight
      let top, bot;
      if (!st.isDay) { top = [6, 10, 26]; bot = [24, 33, 58]; }
      else { top = [37, 99, 235]; bot = [147, 197, 253]; const gold = [251, 146, 60], vio = [124, 58, 237]; top = top.map((v, i) => v + (vio[i] - v) * low * 0.6); bot = bot.map((v, i) => v + (gold[i] - v) * low * 0.8); }
      const grey = st.isDay ? [100, 116, 139] : [30, 41, 59]; top = top.map((v, i) => v + (grey[i] - v) * dim); bot = bot.map((v, i) => v + (grey[i] + 30 - v) * dim);
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgb(${top.map(Math.round)})`); gr.addColorStop(1, `rgb(${bot.map(Math.round)})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      return dim;
    }
    function frame(now) {
      raf = requestAnimationFrame(frame); if (!canvas.isConnected || canvas.offsetParent === null) return;
      const W = canvas.clientWidth, H = canvas.clientHeight; if (!W) return; const t = (now - t0) / 1000; const k = kind(); const reduced = !Store.get('weather.animate');
      const dim = sky(W, H);
      if (!st.isDay && dim < 0.8) stars.forEach((s) => { g.globalAlpha = (0.4 + 0.6 * Math.abs(Math.sin(t * 0.8 + s.p))) * (1 - dim); g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); });
      g.globalAlpha = 1;
      // sun / moon on an arc
      const ax = W * (0.1 + 0.8 * st.sunT), ay = H * 0.85 - Math.sin(Math.PI * st.sunT) * H * 0.62;
      if (st.isDay) { const rg = g.createRadialGradient(ax, ay, 4, ax, ay, 120); rg.addColorStop(0, `rgba(255,244,214,${0.95 - dim * 0.7})`); rg.addColorStop(0.18, `rgba(253,224,71,${0.55 - dim * 0.45})`); rg.addColorStop(1, 'rgba(253,224,71,0)'); g.fillStyle = rg; g.beginPath(); g.arc(ax, ay, 120, 0, 7); g.fill(); g.fillStyle = `rgba(255,250,230,${1 - dim * 0.75})`; g.beginPath(); g.arc(ax, ay, 22, 0, 7); g.fill(); }
      else { const mx = W * 0.78, my = H * 0.22, R = 20, p = st.moon; const x = R * Math.cos(2 * Math.PI * p); const sw = p < 0.5 ? 1 : 0; const sw2 = (p < 0.25 || (p > 0.5 && p < 0.75)) ? 1 - sw : sw;
        g.save(); g.translate(mx, my); g.fillStyle = `rgba(30,41,59,${0.9 - dim * 0.5})`; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
        g.shadowColor = 'rgba(226,232,240,.6)'; g.shadowBlur = 18; g.fillStyle = `rgba(226,232,240,${1 - dim * 0.7})`; g.fill(new Path2D(`M0 ${-R} A${R} ${R} 0 0 ${sw} 0 ${R} A${Math.abs(x)} ${R} 0 0 ${sw2} 0 ${-R}`)); g.restore(); }
      // clouds
      clouds.forEach((c) => { if (!reduced) c.x += c.v * (1 + st.wind / 15); if (c.x - c.s > W) c.x = -c.s * 1.5; const col = k === 'storm' ? '71,85,105' : st.isDay ? '241,245,249' : '148,163,184'; for (let i = 0; i < 5; i++) { const cx = c.x + (i - 2) * c.s * 0.32, cy = c.y + Math.sin(i * 1.7) * c.s * 0.08; const rg = g.createRadialGradient(cx, cy, 2, cx, cy, c.s * 0.45); rg.addColorStop(0, `rgba(${col},${c.a * (0.5 + st.cloud / 200)})`); rg.addColorStop(1, `rgba(${col},0)`); g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, c.s * 0.45, 0, 7); g.fill(); } });
      // precipitation
      const slant = Math.min(6, st.wind / 6);
      if (k === 'rain' || k === 'storm') { g.strokeStyle = 'rgba(191,219,254,.55)'; g.lineWidth = 1.1; g.beginPath(); parts.forEach((p) => { if (!reduced) { p.y += p.v; p.x += slant; } if (p.y > H) { p.y = -20; p.x = Math.random() * W; } g.moveTo(p.x, p.y); g.lineTo(p.x - slant * 1.8, p.y - p.l); }); g.stroke(); }
      if (k === 'snow') { g.fillStyle = 'rgba(255,255,255,.9)'; parts.forEach((p) => { if (!reduced) { p.y += p.v; p.x += Math.sin(t + p.ph) * 0.6 + slant * 0.2; } if (p.y > H) { p.y = -5; p.x = Math.random() * W; } g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }); }
      if (k === 'fog') { for (let i = 0; i < 5; i++) { const y = H * (0.35 + i * 0.13); const x = ((t * 12 * (i % 2 ? 1 : -1)) % W + W) % W; const gr = g.createLinearGradient(0, y - 30, 0, y + 30); gr.addColorStop(0, 'rgba(226,232,240,0)'); gr.addColorStop(0.5, 'rgba(226,232,240,.22)'); gr.addColorStop(1, 'rgba(226,232,240,0)'); g.fillStyle = gr; g.fillRect(x - W, y - 30, W * 2, 60); } }
      if (k === 'storm' && !reduced) { if (Math.random() < 0.006) flash = 1; if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 0.55})`; g.fillRect(0, 0, W, H); flash -= 0.06; } }
      // legibility overlay
      const ov = g.createLinearGradient(0, H * 0.35, 0, H); ov.addColorStop(0, 'rgba(0,0,0,0)'); ov.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = ov; g.fillRect(0, 0, W, H);
    }
    new ResizeObserver(() => { resize(); seed(); }).observe(canvas);
    resize(); raf = requestAnimationFrame(frame);
    return { set(o) { st = { ...st, ...o }; seed(); } };
  }

  // ================================================================ data
  async function load(i = S.active) {
    S.active = i; const loc = S.locs[i]; if (!loc) return;
    $('#wx-main', root).style.opacity = .55;
    try {
      const [w, air] = await Promise.all([Feeds.weather(loc.lat, loc.lon, { days: 16 }), Feeds.air(loc.lat, loc.lon).catch(() => null)]);
      S.w = w; S.air = air; S.day = null; render();
      yearAgo(loc);
    } catch (e) { $('#wx-main', root).innerHTML = UI.empty('wifi-off', 'Weather unavailable', esc(e.message)); }
    $('#wx-main', root).style.opacity = 1; renderLocs();
  }
  const nowIdx = () => { const w = S.w; const now = Date.now(); let k = w.hourly.time.findIndex((t) => localTimeTz(t) > now) - 1; return Math.max(0, k); };
  const localTime = (iso) => new Date(iso + (iso.length <= 16 ? ':00' : ''));

  function nowcast() {
    const m = S.w.minutely_15; if (!m) return '';
    const now = Date.now(); const idx = m.time.findIndex((t) => localTimeTz(t) > now); if (idx < 0) return '';
    const p = m.precipitation.slice(Math.max(0, idx - 1), idx + 12); const raining = p[0] > 0.05;
    const nextRain = p.findIndex((v) => v > 0.1); const stop = p.findIndex((v) => v <= 0.02);
    if (raining && stop > 0) return `Precipitation easing in about ${stop * 15} min`;
    if (raining) return 'Precipitation continuing for at least the next 3 hours';
    if (nextRain > 0) return `Precipitation likely in about ${nextRain * 15} min`;
    const hp = S.w.hourly.precipitation_probability.slice(nowIdx(), nowIdx() + 12); const mx = Math.max(...hp);
    if (mx >= 50) return `${mx}% chance of precipitation around ${fmt.time(localTimeTz(S.w.hourly.time[nowIdx() + hp.indexOf(mx)]))}`;
    return 'No precipitation expected in the next few hours';
  }
  // Open-Meteo returns local wall time for the location; convert using utc_offset_seconds
  function localTimeTz(iso) { const off = S.w.utc_offset_seconds || 0; return Date.parse(iso + 'Z') - off * 1000; }

  // ================================================================ rendering
  const UV = (v) => (v < 3 ? ['Low', 'var(--ok)'] : v < 6 ? ['Moderate', '#eab308'] : v < 8 ? ['High', '#f97316'] : v < 11 ? ['Very high', 'var(--bad)'] : ['Extreme', '#a855f7']);
  const AQI = (v) => (v <= 50 ? ['Good', '#22c55e'] : v <= 100 ? ['Moderate', '#eab308'] : v <= 150 ? ['Unhealthy for sensitive groups', '#f97316'] : v <= 200 ? ['Unhealthy', '#ef4444'] : v <= 300 ? ['Very unhealthy', '#a855f7'] : ['Hazardous', '#7f1d1d']);
  const beaufort = (k) => { const t = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118]; const n = ['Calm', 'Light air', 'Light breeze', 'Gentle breeze', 'Moderate breeze', 'Fresh breeze', 'Strong breeze', 'Near gale', 'Gale', 'Strong gale', 'Storm', 'Violent storm', 'Hurricane']; const i = t.findIndex((x) => k < x); return [i < 0 ? 12 : i, n[i < 0 ? 12 : i]]; };

  function render() {
    const w = S.w, c = w.current, loc = S.locs[S.active]; const wm = Feeds.wmo(c.weather_code, c.is_day); const d = w.daily; const ti = d.time.findIndex((x) => x === w.current.time.slice(0, 10));
    const di = ti >= 0 ? ti : 1;
    const sr = localTimeTz(d.sunrise[di]), ss = localTimeTz(d.sunset[di]); const nowT = Date.now();
    const sunT = c.is_day ? clamp((nowT - sr) / (ss - sr), 0, 1) : 0.5;
    S.scene.set({ code: c.weather_code, isDay: c.is_day, cloud: c.cloud_cover, wind: c.wind_speed_10m, sunT, moon: Geo.moon().phase });
    const tzName = w.timezone_abbreviation || w.timezone; const localNow = new Date().toLocaleTimeString(undefined, { timeZone: w.timezone, hour: '2-digit', minute: '2-digit', hour12: !Store.get('ui.clock24') });
    $('#wx-hero-t', root).innerHTML = `<div class="row" style="gap:8px;font-size:13px;opacity:.9">${icon('map-pin')}<b>${esc(loc.name)}</b>${loc.country ? `<span style="opacity:.7">${esc(loc.country)}</span>` : ''}<span style="opacity:.7">· ${esc(localNow)} ${esc(tzName)}</span></div>
      <div class="row" style="align-items:flex-end;gap:18px;margin-top:6px"><div style="font-size:96px;font-weight:200;line-height:.9;letter-spacing:-.04em">${fmt.temp(c.temperature_2m)}</div>
      <div style="padding-bottom:10px"><div style="font-size:22px;font-weight:600">${esc(wm.text)}</div><div style="opacity:.85">Feels like ${fmt.temp(c.apparent_temperature)} · H ${fmt.temp(d.temperature_2m_max[di])} L ${fmt.temp(d.temperature_2m_min[di])}</div></div></div>
      <div class="row" style="gap:8px;margin-top:12px"><span class="badge" style="background:rgba(0,0,0,.35);color:#fff;height:24px">${icon('umbrella', '', 13)} ${esc(nowcast())}</span></div>`;
    $('#wx-hero-s', root).innerHTML = [['wind', fmt.wind(c.wind_speed_10m) + ' ' + fmt.bearing(c.wind_direction_10m), 'Wind'], ['droplet', c.relative_humidity_2m + '%', 'Humidity'], ['gauge', fmt.pressure(c.pressure_msl), 'Pressure'], ['sun', (c.uv_index ?? 0).toFixed(1), 'UV index'], ['eye', c.visibility != null ? fmt.dist(c.visibility / 1000) : '—', 'Visibility'], ['cloud', c.cloud_cover + '%', 'Cloud']].map(([ic, v, l]) => `<div class="hs-st">${icon(ic, '', 15)}<div><b>${v}</b><span>${l}</span></div></div>`).join('');
    renderHourly(); renderDaily(); renderTiles();
  }

  const METRICS = {
    temp: ['Temperature', (h) => [{ name: 'Temperature', values: h.temperature_2m, color: '#f59e0b', type: 'area', fmt: (v) => fmt.temp(v) }, { name: 'Feels like', values: h.apparent_temperature, color: '#fb7185', dash: '4 4', width: 1.5, fmt: (v) => fmt.temp(v) }], (v) => fmt.temp(v)],
    precip: ['Precipitation', (h) => [{ name: 'Chance', values: h.precipitation_probability, color: '#60a5fa', type: 'area', fmt: (v) => v + '%' }, { name: 'Amount', values: h.precipitation, color: '#3b82f6', type: 'bar', axis: 'right', fmt: (v) => fmt.precip(v) }], (v) => Math.round(v) + '%'],
    wind: ['Wind', (h) => [{ name: 'Wind', values: h.wind_speed_10m, color: '#14b8a6', type: 'area', fmt: (v) => fmt.wind(v) }, { name: 'Gusts', values: h.wind_gusts_10m, color: '#5eead4', dash: '4 4', width: 1.5, fmt: (v) => fmt.wind(v) }], (v) => Math.round(v)],
    humidity: ['Humidity', (h) => [{ name: 'Humidity', values: h.relative_humidity_2m, color: '#38bdf8', type: 'area', fmt: (v) => v + '%' }, { name: 'Dew point', values: h.dew_point_2m, color: '#a78bfa', axis: 'right', fmt: (v) => fmt.temp(v) }], (v) => Math.round(v) + '%'],
    uv: ['UV', (h) => [{ name: 'UV index', values: h.uv_index, color: '#f97316', type: 'area', fmt: (v) => (v ?? 0).toFixed(1) }], (v) => v.toFixed(0)],
    pressure: ['Pressure', (h) => [{ name: 'Pressure', values: h.pressure_msl, color: '#a78bfa', type: 'area', fmt: (v) => fmt.pressure(v) }], (v) => Math.round(v)],
    cloud: ['Clouds', (h) => [{ name: 'Cloud cover', values: h.cloud_cover, color: '#94a3b8', type: 'area', fmt: (v) => v + '%' }], (v) => Math.round(v) + '%'],
  };
  function renderHourly() {
    const w = S.w, h = w.hourly; let start = nowIdx(), len = 48;
    if (S.day != null) { start = h.time.findIndex((t) => t.startsWith(w.daily.time[S.day])); len = 24; }
    const sl = (a) => a.slice(start, start + len);
    const hh = Object.fromEntries(Object.entries(h).map(([k, v]) => [k, sl(v)]));
    const [title, ser, yf] = METRICS[S.metric];
    $('#wx-h-title', root).textContent = S.day != null ? `${fmt.date(w.daily.time[S.day] + 'T12:00', { weekday: 'long', month: 'short', day: 'numeric' })} · hour by hour` : 'Next 48 hours';
    $('#wx-reset', root).classList.toggle('hidden', S.day == null);
    const nightBands = []; let from = null; hh.is_day.forEach((d, i) => { if (!d && from == null) from = i; if ((d || i === hh.is_day.length - 1) && from != null) { nightBands.push({ from, to: i, color: 'rgba(99,102,241,.07)' }); from = null; } });
    S.chart?.destroy?.();
    S.chart = Charts.line($('#wx-chart', root), { labels: hh.time, series: ser(hh), height: 210, yFmt: yf, xFmt: (t, i, full) => { const d = localTime(t); return full ? d.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : (d.getHours() === 0 ? d.toLocaleDateString(undefined, { weekday: 'short' }) : d.toLocaleTimeString(undefined, { hour: '2-digit', hour12: !Store.get('ui.clock24') })); }, xTicks: 12, band: nightBands, markers: S.day == null ? [{ i: 0, label: 'Now', color: 'var(--accent-2)' }] : [] });
    $('#wx-strip', root).innerHTML = hh.time.map((t, i) => { const wm = Feeds.wmo(hh.weather_code[i], hh.is_day[i]); const d = localTime(t); return `<div class="hr ${i === 0 && S.day == null ? 'now' : ''}"><span class="faint">${i === 0 && S.day == null ? 'Now' : d.toLocaleTimeString(undefined, { hour: '2-digit', hour12: !Store.get('ui.clock24') })}</span>${icon(wm.icon, '', 22)}<b>${fmt.temp(hh.temperature_2m[i])}</b><span class="info" style="font-size:11px">${hh.precipitation_probability[i] >= 20 ? hh.precipitation_probability[i] + '%' : '&nbsp;'}</span><span class="faint" style="font-size:10.5px;display:inline-flex;align-items:center;gap:2px"><i style="display:inline-flex;transform:rotate(${hh.wind_direction_10m[i] + 180}deg)">${icon('arrow-up', '', 10)}</i>${Math.round(hh.wind_speed_10m[i])}</span></div>`; }).join('');
  }
  function renderDaily() {
    const d = S.w.daily; const lo = Math.min(...d.temperature_2m_min), hi = Math.max(...d.temperature_2m_max); const today = S.w.current.time.slice(0, 10);
    $('#wx-daily', root).innerHTML = d.time.map((t, i) => { if (t < today) return ''; const wm = Feeds.wmo(d.weather_code[i]); const a = (d.temperature_2m_min[i] - lo) / (hi - lo || 1) * 100, b = (d.temperature_2m_max[i] - lo) / (hi - lo || 1) * 100; const cur = t === today ? (S.w.current.temperature_2m - lo) / (hi - lo || 1) * 100 : null;
      return `<div class="dy ${S.day === i ? 'on' : ''}" data-day="${i}"><span style="width:84px;font-weight:550">${t === today ? 'Today' : fmt.date(t + 'T12:00', { weekday: 'short', day: 'numeric' })}</span><span style="width:30px">${icon(wm.icon, '', 20)}</span><span class="info" style="width:44px;font-size:12px">${d.precipitation_probability_max[i] >= 15 ? d.precipitation_probability_max[i] + '%' : ''}</span><span class="faint mono" style="width:38px;text-align:right">${fmt.temp(d.temperature_2m_min[i])}</span>
        <div class="rng"><i style="left:${a}%;width:${Math.max(3, b - a)}%;background:linear-gradient(90deg,${tempColor(d.temperature_2m_min[i])},${tempColor(d.temperature_2m_max[i])})"></i>${cur != null ? `<b style="left:calc(${cur}% - 4px)"></b>` : ''}</div><span class="mono" style="width:38px">${fmt.temp(d.temperature_2m_max[i])}</span><span class="faint truncate" style="width:120px;font-size:11.5px">${esc(wm.text)}</span></div>`; }).join('');
  }
  const tempColor = (c) => (c <= -10 ? '#818cf8' : c <= 0 ? '#60a5fa' : c <= 10 ? '#22d3ee' : c <= 18 ? '#4ade80' : c <= 25 ? '#facc15' : c <= 32 ? '#fb923c' : '#ef4444');

  function renderTiles() {
    const w = S.w, c = w.current, d = w.daily, h = w.hourly, i0 = nowIdx(); const di = Math.max(0, d.time.indexOf(c.time.slice(0, 10)));
    const uv = c.uv_index ?? h.uv_index[i0] ?? 0; const [uvL, uvC] = UV(uv); const uvMax = d.uv_index_max[di];
    const [bf, bfN] = beaufort(c.wind_speed_10m);
    const pTrend = h.pressure_msl[i0] - h.pressure_msl[Math.max(0, i0 - 3)];
    const sr = localTimeTz(d.sunrise[di]), ss = localTimeTz(d.sunset[di]); const st = Geo.sunTimes(S.locs[S.active].lat, S.locs[S.active].lon, new Date());
    const frac = clamp((Date.now() - sr) / (ss - sr), 0, 1); const dayLen = d.daylight_duration[di]; const prevLen = d.daylight_duration[Math.max(0, di - 1)];
    const moon = Geo.moon(); const nextFull = new Date(Date.now() + (((0.5 - moon.phase) + 1) % 1) * 29.53 * 86400000); const nextNew = new Date(Date.now() + ((1 - moon.phase) % 1) * 29.53 * 86400000);
    const tz = w.timezone; const tf = (ms) => new Date(ms).toLocaleTimeString(undefined, { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: !Store.get('ui.clock24') });
    const past24 = h.precipitation.slice(Math.max(0, i0 - 24), i0).reduce((a, b) => a + (b || 0), 0); const next24 = h.precipitation.slice(i0, i0 + 24).reduce((a, b) => a + (b || 0), 0);
    const dew = c.dew_point_2m ?? h.dew_point_2m[i0]; const comfort = dew < 10 ? 'Dry' : dew < 16 ? 'Comfortable' : dew < 21 ? 'Humid' : 'Oppressive';
    const a = S.air?.current; const aqi = a?.us_aqi; const [aqL, aqC] = aqi != null ? AQI(aqi) : ['—', 'var(--muted)'];
    const pollen = a ? [['Grass', a.grass_pollen], ['Birch', a.birch_pollen], ['Alder', a.alder_pollen], ['Ragweed', a.ragweed_pollen]].filter(([, v]) => v != null) : [];
    const cape = h.cape?.[i0];
    const tile = (ic, title, body, span = 1) => `<div class="card wt" style="grid-column:span ${span}"><div class="eyebrow row" style="gap:6px">${icon(ic, '', 13)}${title}</div>${body}</div>`;
    const arc = (() => { const W = 220, H = 92, r = 84, cx = W / 2, cy = 88; const pt = (t) => [cx - r * Math.cos(Math.PI * t), cy - r * Math.sin(Math.PI * t)]; const [px, py] = pt(frac); return `<svg width="100%" viewBox="0 0 ${W} ${H + 6}"><path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="var(--border-strong)" stroke-dasharray="3 4"/><path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${px} ${py}" fill="none" stroke="#f59e0b" stroke-width="2.5"/><line x1="8" x2="${W - 8}" y1="${cy}" y2="${cy}" stroke="var(--border-strong)"/>${c.is_day ? `<circle cx="${px}" cy="${py}" r="7" fill="#fbbf24" stroke="#fff7" stroke-width="3"/>` : ''}</svg>`; })();
    const moonSvg = (() => { const R = 30, p = moon.phase; const x = R * Math.cos(2 * Math.PI * p); const sweep = p < 0.5 ? 1 : 0; return `<svg width="70" height="70" viewBox="-35 -35 70 70"><circle r="${R}" fill="#1e293b"/><path d="M0 ${-R} A${R} ${R} 0 0 ${sweep} 0 ${R} A${Math.abs(x)} ${R} 0 0 ${(p < 0.25 || (p > 0.5 && p < 0.75)) ? 1 - sweep : sweep} 0 ${-R}" fill="#e2e8f0"/></svg>`; })();
    $('#wx-tiles', root).innerHTML = [
      tile('sun', 'UV index', `<div class="row between"><div><div class="tv">${uv.toFixed(1)}</div><div style="color:${uvC};font-weight:600">${uvL}</div></div>${Charts.gauge(uv, { max: 11, size: 96, color: uvC, label: '', sub: '' })}</div><div class="faint ts">Peak today ${uvMax?.toFixed(1) ?? '—'} · ${uvMax >= 6 ? 'Use sun protection 10:00–16:00' : 'Low risk for most people'}</div>`),
      tile('wind', 'Wind', `<div class="row between"><div><div class="tv">${fmt.wind(c.wind_speed_10m)}</div><div class="text2">Gusts ${fmt.wind(c.wind_gusts_10m)}</div><div class="faint ts">Beaufort ${bf} · ${bfN}</div></div><svg width="92" height="92" viewBox="-50 -50 100 100"><circle r="44" fill="none" stroke="var(--border-strong)"/>${['N', 'E', 'S', 'W'].map((l, k) => `<text x="${Math.sin(k * Math.PI / 2) * 36}" y="${-Math.cos(k * Math.PI / 2) * 36 + 4}" text-anchor="middle" font-size="10" fill="var(--muted)">${l}</text>`).join('')}<g transform="rotate(${c.wind_direction_10m + 180})"><path d="M0 -30 L7 6 L0 0 L-7 6Z" fill="var(--teal)"/><line y1="0" y2="28" stroke="var(--teal)" stroke-width="2"/></g></svg></div><div class="faint ts">From ${fmt.bearing(c.wind_direction_10m)} (${Math.round(c.wind_direction_10m)}°)</div>`),
      tile('activity', 'Air quality', `<div class="row between"><div><div class="tv" style="color:${aqC}">${aqi ?? '—'}</div><div style="color:${aqC};font-weight:600;font-size:12.5px">${aqL}</div></div>${aqi != null ? Charts.gauge(aqi, { max: 300, size: 96, color: aqC }) : ''}</div>${a ? `<div class="kv ts" style="margin-top:4px"><span>PM2.5</span><span>${a.pm2_5?.toFixed(1)} µg/m³</span><span>PM10</span><span>${a.pm10?.toFixed(1)} µg/m³</span><span>O₃ · NO₂</span><span>${Math.round(a.ozone)} · ${Math.round(a.nitrogen_dioxide)} µg/m³</span></div>` : '<div class="faint ts">Unavailable</div>'}`, 1),
      tile('sunrise', 'Sun', `${arc}<div class="row between ts"><span>${icon('sunrise', '', 13)} ${tf(sr)}</span><span>${icon('sunset', '', 13)} ${tf(ss)}</span></div><div class="faint ts">Daylight ${Math.floor(dayLen / 3600)}h ${Math.round(dayLen % 3600 / 60)}m (${dayLen - prevLen >= 0 ? '+' : '−'}${Math.abs(Math.round((dayLen - prevLen) / 60))}m vs yesterday)${st.goldenSet ? ` · Golden hour ${tf(+st.goldenSet)}` : ''}</div>`),
      tile('moon', 'Moon', `<div class="row" style="gap:14px">${moonSvg}<div><div style="font-weight:600">${moon.name}</div><div class="text2">${Math.round(moon.illum * 100)}% illuminated</div><div class="faint ts">Age ${moon.age.toFixed(1)} days</div></div></div><div class="kv ts" style="margin-top:8px"><span>Next full moon</span><span>${fmt.date(nextFull)}</span><span>Next new moon</span><span>${fmt.date(nextNew)}</span></div>`),
      tile('droplet', 'Humidity', `<div class="tv">${c.relative_humidity_2m}%</div><div class="text2">Dew point ${fmt.temp(dew)} · ${comfort}</div><div class="progress ts" style="margin-top:10px"><i style="width:${c.relative_humidity_2m}%;background:#38bdf8"></i></div>`),
      tile('gauge', 'Pressure', `<div class="tv">${fmt.pressure(c.pressure_msl)}</div><div class="text2">${pTrend > 0.6 ? '↑ Rising' : pTrend < -0.6 ? '↓ Falling' : '→ Steady'} (${pTrend >= 0 ? '+' : ''}${pTrend.toFixed(1)} hPa / 3h)</div><div class="faint ts">${pTrend < -1.5 ? 'Falling fast — unsettled weather likely' : pTrend > 1.5 ? 'Rising — improving conditions' : 'Little change expected'}</div>${Charts.spark(h.pressure_msl.slice(Math.max(0, i0 - 24), i0 + 24), { w: 220, h: 34, color: '#a78bfa' })}`),
      tile('umbrella', 'Precipitation', `<div class="tv">${fmt.precip(next24)}</div><div class="text2">expected in next 24 h</div><div class="faint ts">${fmt.precip(past24)} in the last 24 h · ${d.precipitation_hours[di]} h of rain today</div>`),
      tile('eye', 'Visibility', `<div class="tv">${c.visibility != null ? fmt.dist(c.visibility / 1000) : '—'}</div><div class="text2">${c.visibility >= 20000 ? 'Perfectly clear' : c.visibility >= 10000 ? 'Clear' : c.visibility >= 4000 ? 'Haze' : c.visibility >= 1000 ? 'Mist' : 'Fog'}</div><div class="faint ts">Cloud cover ${c.cloud_cover}%</div>`),
      tile('zap', 'Storm potential', `<div class="tv">${cape != null ? Math.round(cape) : '—'}<span class="faint" style="font-size:13px"> J/kg</span></div><div class="text2">${cape == null ? '' : cape < 300 ? 'Stable atmosphere' : cape < 1000 ? 'Marginal instability' : cape < 2500 ? 'Moderate — thunderstorms possible' : 'High — strong storms possible'}</div><div class="faint ts">Freezing level ${h.freezing_level_height?.[i0] != null ? fmt.num(h.freezing_level_height[i0], 0) + ' m' : '—'}</div>`),
      pollen.length ? tile('leaf', 'Pollen', `<div class="col" style="gap:7px;margin-top:4px">${pollen.map(([n, v]) => `<div class="row" style="gap:8px;font-size:12px"><span style="width:62px" class="text2">${n}</span><div class="progress grow"><i style="width:${Math.min(100, v / 2)}%;background:${v > 80 ? 'var(--bad)' : v > 20 ? 'var(--warn)' : 'var(--ok)'}"></i></div><span class="mono" style="width:44px;text-align:right">${Math.round(v)}</span></div>`).join('')}</div><div class="faint ts">grains/m³ (CAMS Europe model)</div>`) : '',
      tile('history', 'Year ago', `<div id="wx-yago" class="text2">Loading…</div>`),
    ].join('');
  }
  async function yearAgo(loc) {
    const d = new Date(); d.setFullYear(d.getFullYear() - 1); const iso = fmt.iso(d);
    try { const j = await Net.json(`https://archive-api.open-meteo.com/v1/archive?latitude=${loc.lat}&longitude=${loc.lon}&start_date=${iso}&end_date=${iso}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code&timezone=auto`, { ttl: 86400 * 3 }); const x = j.daily; const el = $('#wx-yago', root); if (!el) return; const diff = S.w.daily.temperature_2m_max[Math.max(0, S.w.daily.time.indexOf(S.w.current.time.slice(0, 10)))] - x.temperature_2m_max[0];
      el.innerHTML = `<div class="tv">${fmt.temp(x.temperature_2m_max[0])} / ${fmt.temp(x.temperature_2m_min[0])}</div><div>${esc(Feeds.wmo(x.weather_code[0]).text)} · ${fmt.precip(x.precipitation_sum[0])}</div><div class="faint ts">Today is ${Math.abs(diff).toFixed(1)}° ${diff >= 0 ? 'warmer' : 'cooler'} than ${fmt.date(iso + 'T12:00', { month: 'short', day: 'numeric', year: 'numeric' })}</div>`; }
    catch { const el = $('#wx-yago', root); if (el) el.textContent = 'Historical data unavailable'; }
  }

  // ================================================================ radar
  async function radar() {
    const el = $('#wx-radar', root); if (!el) return; const loc = S.locs[S.active];
    if (!S.radarMap) { S.radarMap = GeoKit.createMap(el, { center: [loc.lat, loc.lon], zoom: 6, labels: true, minZoom: 3 }); }
    else S.radarMap.setView([loc.lat, loc.lon], 6);
    try {
      const j = await Net.json('https://api.rainviewer.com/public/weather-maps.json', { ttl: 300 });
      const frames = [...j.radar.past, ...(j.radar.nowcast || [])]; S.frames?.forEach((f) => f.layer.remove());
      S.frames = frames.map((f) => ({ t: f.time * 1000, nowcast: !j.radar.past.includes(f), layer: L.tileLayer(`${j.host}${f.path}/256/{z}/{x}/{y}/6/1_1.png`, { opacity: 0, maxNativeZoom: 7, maxZoom: 19, zIndex: 5 }).addTo(S.radarMap) }));
      let k = j.radar.past.length - 1; const show = (i) => { S.frames.forEach((f, n) => f.layer.setOpacity(n === i ? 0.75 : 0)); const f = S.frames[i]; $('#rd-t', root).textContent = `${fmt.time(f.t)}${f.nowcast ? ' (forecast)' : ''}`; $('#rd-s', root).value = i; };
      $('#rd-s', root).max = S.frames.length - 1; show(k);
      $('#rd-s', root).oninput = (e) => { k = +e.target.value; show(k); };
      clearInterval(S.rdTimer); let playing = true; $('#rd-p', root).innerHTML = icon('pause');
      $('#rd-p', root).onclick = () => { playing = !playing; $('#rd-p', root).innerHTML = icon(playing ? 'pause' : 'play'); };
      S.rdTimer = setInterval(() => { if (!playing || App.current !== 'weather' || !el.isConnected) return; k = (k + 1) % S.frames.length; show(k); }, 700);
      L.circleMarker([loc.lat, loc.lon], { radius: 6, color: '#fff', weight: 2, fillColor: 'var(--accent)', fillOpacity: 1 }).addTo(S.radarMap);
    } catch (e) { $('#rd-t', root).textContent = 'Radar unavailable'; }
  }

  // ================================================================ locations
  function renderLocs() {
    $('#wx-locs', root).innerHTML = S.locs.map((l, i) => `<button class="chip ${i === S.active ? 'on' : ''}" data-loc="${i}">${i === 0 && l.current ? icon('locate', '', 13) : ''}${esc(l.name)}${i > 0 ? `<span data-rmloc="${i}" style="opacity:.6;margin-left:2px">${icon('x', '', 12)}</span>` : ''}</button>`).join('') + `<button class="chip" id="wx-add">${icon('plus', '', 13)}Add city</button>`;
  }
  function saveLocs() { Store.set('weather.locations', S.locs.filter((l) => !l.current)); }
  async function addCity() {
    const body = h(`<div><div class="input-icon">${icon('search')}<input class="input" placeholder="Search any city or town…" autofocus></div><div class="list card" style="margin-top:10px;max-height:320px;overflow:auto"></div></div>`);
    const m = UI.modal({ title: 'Add location', icon: 'map-pin', body });
    const inp = body.querySelector('input'), list = body.querySelector('.list'); let res = [];
    inp.oninput = debounce(async () => { if (inp.value.trim().length < 2) return; res = await Feeds.geocode(inp.value).catch(() => []); list.innerHTML = res.map((r, i) => `<div class="li" data-i="${i}">${UI.flag(r.cc)}<div class="grow"><div>${esc(r.name)}</div><div class="sub">${esc([r.admin, r.country].filter(Boolean).join(', '))} · ${fmt.coord(r.lat, r.lon, 2)}${r.pop ? ' · pop ' + fmt.compact(r.pop) : ''}</div></div></div>`).join('') || '<div class="card-b faint">No matches</div>'; }, 250);
    list.onclick = (e) => { const li = e.target.closest('[data-i]'); if (!li) return; const r = res[+li.dataset.i]; S.locs.push({ name: r.name, country: r.country, lat: r.lat, lon: r.lon }); saveLocs(); m.close(); load(S.locs.length - 1); };
  }

  App.register({
    id: 'weather', title: 'Weather', subtitle: 'Live conditions · forecast · air quality · radar', icon: 'cloud-sun', group: 'Core',
    async mount(el) {
      root = el;
      el.innerHTML = `<style>
        .wx-hero{position:relative;border-radius:22px;overflow:hidden;min-height:330px;color:#fff;border:1px solid var(--border)}.wx-hero canvas{position:absolute;inset:0;width:100%;height:100%}
        .wx-hero .in{position:relative;z-index:1;padding:24px 28px;display:flex;flex-direction:column;justify-content:space-between;min-height:330px}
        .hs-row{display:flex;gap:10px;flex-wrap:wrap}.hs-st{display:flex;align-items:center;gap:9px;padding:9px 13px;border-radius:12px;background:rgba(0,0,0,.28);backdrop-filter:blur(8px)}.hs-st b{display:block;font-size:14px}.hs-st span{font-size:11px;opacity:.75}
        .hstrip{display:flex;gap:4px;overflow-x:auto;padding:6px 2px 10px}.hr{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:56px;padding:9px 4px;border-radius:12px;font-size:12.5px}.hr.now{background:var(--accent-soft)}
        .dy{display:flex;align-items:center;gap:10px;padding:9px 14px;border-bottom:1px solid var(--border);cursor:pointer;font-size:13px}.dy:hover{background:var(--hover)}.dy.on{background:var(--accent-soft)}
        .rng{position:relative;flex:1;height:6px;border-radius:6px;background:var(--surface-3)}.rng i{position:absolute;top:0;bottom:0;border-radius:6px}.rng b{position:absolute;top:-2px;width:10px;height:10px;border-radius:50%;background:#fff;border:2px solid var(--bg)}
        .wt{padding:14px 16px;display:flex;flex-direction:column;gap:4px;min-height:150px}.wt .tv{font-size:28px;font-weight:650;letter-spacing:-.02em;line-height:1.1}.ts{font-size:12px;margin-top:2px}
      </style>
      <div class="page"><div class="row between" style="margin-bottom:14px;gap:10px;flex-wrap:wrap"><div class="row wrap" id="wx-locs" style="gap:6px"></div><div class="row"><div id="wx-units"></div><button class="btn icon sm" id="wx-refresh">${icon('refresh')}</button></div></div>
      <div id="wx-main">
        <div class="wx-hero"><canvas id="wx-canvas"></canvas><div class="in"><div id="wx-hero-t"></div><div class="hs-row" id="wx-hero-s"></div></div></div>
        <div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:14px;margin-top:14px">
          <div class="card"><div class="card-h"><div class="title">${icon('activity')}<span id="wx-h-title">Next 48 hours</span><button class="btn sm ghost hidden" id="wx-reset">${icon('x')}Back to now</button></div><div id="wx-metric"></div></div><div class="card-b" style="padding-bottom:4px"><div id="wx-chart"></div><div class="hstrip" id="wx-strip"></div></div></div>
          <div class="card"><div class="card-h"><div class="title">${icon('calendar')}16-day forecast</div><span class="faint" style="font-size:11.5px">click a day for hourly detail</span></div><div id="wx-daily" style="max-height:420px;overflow:auto"></div></div>
        </div>
        <div class="grid g4" id="wx-tiles" style="margin-top:14px"></div>
        <div class="card" style="margin-top:14px;overflow:hidden"><div class="card-h"><div class="title">${icon('cloud-rain')}Precipitation radar</div><div class="row"><span class="mono faint" id="rd-t" style="font-size:12px"></span><button class="btn icon sm" id="rd-p"></button><input type="range" id="rd-s" min="0" max="10" style="width:200px"></div></div><div id="wx-radar" style="height:420px"></div><div class="faint" style="font-size:11px;padding:6px 14px">Radar © RainViewer · forecast data © Open-Meteo (CC-BY 4.0)</div></div>
      </div></div>`;
      S.scene = Scene($('#wx-canvas', el));
      $('#wx-metric', el).appendChild(UI.seg(Object.entries(METRICS).map(([k, v]) => [k, v[0]]), S.metric, (v) => { S.metric = v; renderHourly(); }, 'sm'));
      $('#wx-units', el).appendChild(UI.seg([['C', '°C'], ['F', '°F']], Store.get('units.temp'), (v) => { Store.set('units.temp', v); render(); }, 'sm'));
      $('#wx-reset', el).onclick = () => { S.day = null; renderHourly(); renderDaily(); };
      $('#wx-daily', el).onclick = (e) => { const r = e.target.closest('[data-day]'); if (!r) return; S.day = +r.dataset.day; renderHourly(); renderDaily(); };
      $('#wx-locs', el).onclick = (e) => { const rm = e.target.closest('[data-rmloc]'); if (rm) { e.stopPropagation(); S.locs.splice(+rm.dataset.rmloc, 1); saveLocs(); load(0); return; } const b = e.target.closest('[data-loc]'); if (b) { load(+b.dataset.loc); radar(); } if (e.target.closest('#wx-add')) addCity(); };
      $('#wx-refresh', el).onclick = () => load();
      const here = await App.location();
      S.locs = [{ name: here.name || 'Current location', country: here.country, lat: here.lat, lon: here.lon, current: true }, ...(Store.get('weather.locations') || [])];
      await load(0); radar();
      setInterval(() => { if (App.current === 'weather') load(); }, 15 * 60000);
    },
    show(p) {
      if (p && p.lat != null) { let i = S.locs.findIndex((l) => Math.abs(l.lat - p.lat) < 0.01 && Math.abs(l.lon - p.lon) < 0.01); if (i < 0) { S.locs.push({ name: p.name || fmt.coord(p.lat, p.lon, 2), lat: p.lat, lon: p.lon }); i = S.locs.length - 1; saveLocs(); } load(i).then(radar); }
      setTimeout(() => S.radarMap?.invalidateSize(), 50);
    },
  });
})();
