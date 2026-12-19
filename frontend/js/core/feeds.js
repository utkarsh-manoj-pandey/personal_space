/* Feeds — key-less live data sources shared by Home, World Monitor, Weather and others. All calls are cached (stale-if-error). */
(function () {
  'use strict';
  const ago = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

  const MARKETS = [
    { sym: '^GSPC', name: 'S&P 500', group: 'Indices', region: 'US' }, { sym: '^IXIC', name: 'Nasdaq', group: 'Indices', region: 'US' }, { sym: '^DJI', name: 'Dow Jones', group: 'Indices', region: 'US' },
    { sym: '^FTSE', name: 'FTSE 100', group: 'Indices', region: 'UK' }, { sym: '^GDAXI', name: 'DAX', group: 'Indices', region: 'DE' }, { sym: '^FCHI', name: 'CAC 40', group: 'Indices', region: 'FR' },
    { sym: '^N225', name: 'Nikkei 225', group: 'Indices', region: 'JP' }, { sym: '^HSI', name: 'Hang Seng', group: 'Indices', region: 'HK' }, { sym: '000001.SS', name: 'Shanghai', group: 'Indices', region: 'CN' },
    { sym: '^NSEI', name: 'Nifty 50', group: 'Indices', region: 'IN' }, { sym: '^BSESN', name: 'Sensex', group: 'Indices', region: 'IN' }, { sym: '^AXJO', name: 'ASX 200', group: 'Indices', region: 'AU' },
    { sym: 'GC=F', name: 'Gold', group: 'Commodities', unit: '$/oz' }, { sym: 'SI=F', name: 'Silver', group: 'Commodities', unit: '$/oz' }, { sym: 'CL=F', name: 'WTI Crude', group: 'Commodities', unit: '$/bbl' },
    { sym: 'BZ=F', name: 'Brent', group: 'Commodities', unit: '$/bbl' }, { sym: 'NG=F', name: 'Natural Gas', group: 'Commodities', unit: '$/MMBtu' }, { sym: 'HG=F', name: 'Copper', group: 'Commodities', unit: '$/lb' },
    { sym: '^VIX', name: 'VIX', group: 'Risk' }, { sym: '^TNX', name: 'US 10Y', group: 'Risk', unit: '%' }, { sym: 'DX-Y.NYB', name: 'US Dollar Idx', group: 'Risk' },
    { sym: 'EURUSD=X', name: 'EUR/USD', group: 'FX' }, { sym: 'USDJPY=X', name: 'USD/JPY', group: 'FX' }, { sym: 'GBPUSD=X', name: 'GBP/USD', group: 'FX' }, { sym: 'USDINR=X', name: 'USD/INR', group: 'FX' }, { sym: 'USDCNY=X', name: 'USD/CNY', group: 'FX' },
  ];
  const CRYPTO = ['bitcoin', 'ethereum', 'solana', 'binancecoin', 'ripple', 'cardano', 'dogecoin'];

  const Feeds = {
    MARKETS,
    async quakes(period = 'day', minMag = 2.5) {
      const level = minMag >= 4.5 ? '4.5' : minMag >= 2.5 ? '2.5' : minMag >= 1 ? '1.0' : 'all';
      const j = await Net.json(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${level}_${period}.geojson`, { ttl: 120 });
      return j.features.map((f) => ({ id: f.id, mag: f.properties.mag, place: f.properties.place || 'Unknown', time: f.properties.time, url: f.properties.url, tsunami: f.properties.tsunami, alert: f.properties.alert, felt: f.properties.felt, sig: f.properties.sig, depth: f.geometry.coordinates[2], lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], type: f.properties.type }))
        .filter((q) => q.mag != null && q.mag >= minMag).sort((a, b) => b.time - a.time);
    },
    async gdacs() {
      const j = await Net.json(`https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=EQ;TC;FL;VO;DR;WF&alertlevel=Green;Orange;Red&fromDate=${ago(21)}`, { ttl: 900, timeout: 20000 });
      const TYPE = { EQ: 'Earthquake', TC: 'Tropical Cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire' };
      return (j.features || []).map((f) => { const p = f.properties; return { id: p.eventtype + p.eventid, type: p.eventtype, typeName: TYPE[p.eventtype] || p.eventtype, name: p.name || p.eventname, level: p.alertlevel, country: (p.country || '').replace(/,\s*$/, ''), iso3: p.iso3, from: p.fromdate, to: p.todate, current: p.iscurrent === 'true', severity: p.severitydata?.severitytext || '', url: p.url?.report, icon: p.icon, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }; })
        .sort((a, b) => ({ Red: 0, Orange: 1, Green: 2 }[a.level] - { Red: 0, Orange: 1, Green: 2 }[b.level]) || new Date(b.to) - new Date(a.to));
    },
    async eonet(days = 30) {
      const j = await Net.json(`https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=${days}&limit=300`, { ttl: 1800, timeout: 20000 });
      return (j.events || []).map((e) => { const g = e.geometry[e.geometry.length - 1]; const c = g.type === 'Point' ? g.coordinates : g.coordinates[0][0]; return { id: e.id, title: e.title, cat: e.categories[0]?.title || 'Event', catId: e.categories[0]?.id, date: g.date, lat: c[1], lon: c[0], mag: g.magnitudeValue, magUnit: g.magnitudeUnit, source: e.sources[0]?.url, track: e.geometry.length > 1 && g.type === 'Point' ? e.geometry.map((x) => [x.coordinates[1], x.coordinates[0]]) : null }; });
    },
    async iss() {
      try { const j = await Net.json('https://api.wheretheiss.at/v1/satellites/25544', { timeout: 9000 }); return { lat: j.latitude, lon: j.longitude, alt: j.altitude, vel: j.velocity, vis: j.visibility, footprint: j.footprint, t: j.timestamp * 1000 }; }
      catch { const j = await Net.json('http://api.open-notify.org/iss-now.json', { timeout: 8000 }); return { lat: +j.iss_position.latitude, lon: +j.iss_position.longitude, alt: 420, vel: 27600, t: j.timestamp * 1000 }; }
    },
    async issTrack() {
      const now = Math.floor(Date.now() / 1000); const ts = []; for (let k = -45; k <= 90; k += 5) ts.push(now + k * 60);
      const j = await Net.json(`https://api.wheretheiss.at/v1/satellites/25544/positions?timestamps=${ts.join(',')}&units=kilometers`, { ttl: 600, timeout: 12000 });
      return j.map((p) => ({ lat: p.latitude, lon: p.longitude, t: p.timestamp * 1000 }));
    },
    async astronauts() { const j = await Net.json('http://api.open-notify.org/astros.json', { ttl: 3600 * 6 }); return j.people || []; },
    async space() {
      const [kp, wind, scales, xray, alerts] = await Promise.allSettled([
        Net.json('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', { ttl: 600 }),
        Net.json('https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json', { ttl: 300, timeout: 20000 }),
        Net.json('https://services.swpc.noaa.gov/products/noaa-scales.json', { ttl: 600 }),
        Net.json('https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json', { ttl: 600, timeout: 20000 }),
        Net.json('https://services.swpc.noaa.gov/products/alerts.json', { ttl: 900 }),
      ]);
      const out = {};
      if (kp.status === 'fulfilled') { const rows = Array.isArray(kp.value[0]) ? kp.value.slice(1).map((r) => ({ t: r[0], kp: +r[1] })) : kp.value.map((r) => ({ t: r.time_tag, kp: +r.Kp })); out.kpSeries = rows.slice(-24); out.kp = rows.length ? rows[rows.length - 1].kp : null; }
      if (wind.status === 'fulfilled') { const w = wind.value.filter((r) => r.proton_speed != null); const act = w.find((r) => r.active) || w[0]; if (act) { out.windSpeed = act.proton_speed; out.density = act.proton_density; out.windT = act.time_tag; } out.windSeries = w.slice(0, 120).reverse().map((r) => r.proton_speed); }
      if (scales.status === 'fulfilled') { const s = scales.value['0']; out.scales = { R: +s.R.Scale || 0, S: +s.S.Scale || 0, G: +s.G.Scale || 0 }; const f = scales.value['1']; out.prob = { minorFlare: f?.R?.MinorProb, majorFlare: f?.R?.MajorProb, storm: f?.S?.Prob }; }
      if (xray.status === 'fulfilled') { const long = xray.value.filter((r) => r.energy === '0.1-0.8nm'); const last = long[long.length - 1]; if (last) { const f = last.flux; out.xrayFlux = f; out.flareClass = f >= 1e-4 ? 'X' + (f / 1e-4).toFixed(1) : f >= 1e-5 ? 'M' + (f / 1e-5).toFixed(1) : f >= 1e-6 ? 'C' + (f / 1e-6).toFixed(1) : f >= 1e-7 ? 'B' + (f / 1e-7).toFixed(1) : 'A' + (f / 1e-8).toFixed(1); } out.xraySeries = long.filter((_, i) => i % 6 === 0).map((r) => Math.log10(r.flux)); }
      if (alerts.status === 'fulfilled') out.alerts = alerts.value.slice(0, 8).map((a) => ({ t: a.issue_datetime, id: a.product_id, msg: (a.message || '').split('\n').find((l) => /^(WARNING|ALERT|WATCH|SUMMARY|EXTENDED WARNING|CANCEL)/.test(l)) || (a.message || '').split('\n')[2] || a.product_id, raw: a.message }));
      return out;
    },
    async outages() {
      const now = Math.floor(Date.now() / 1000);
      const j = await Net.json(`https://api.ioda.inetintel.cc.gatech.edu/v2/outages/summary?from=${now - 86400}&until=${now}&entityType=country`, { ttl: 900, timeout: 20000 });
      return (j.data || []).map((d) => ({ code: d.entity.code, name: d.entity.name, score: d.scores.overall, events: d.event_cnt, methods: Object.keys(d.scores).filter((k) => k !== 'overall') })).sort((a, b) => b.score - a.score);
    },
    async kev(limit = 40) {
      const j = await Net.json('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', { ttl: 3600 * 3, timeout: 30000 });
      const v = (j.vulnerabilities || []).slice().sort((a, b) => (b.dateAdded > a.dateAdded ? 1 : -1));
      return { catalogVersion: j.catalogVersion, released: j.dateReleased, total: j.count, items: v.slice(0, limit).map((x) => ({ cve: x.cveID, vendor: x.vendorProject, product: x.product, name: x.vulnerabilityName, added: x.dateAdded, due: x.dueDate, ransomware: x.knownRansomwareCampaignUse === 'Known', desc: x.shortDescription, action: x.requiredAction })), last7: v.filter((x) => new Date(x.dateAdded) > Date.now() - 7 * 86400000).length };
    },
    async quote(sym, range = '1d', interval = '15m') {
      const u = (host) => `https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}&includePrePost=false`;
      let j;
      try { j = await Net.json(u('query1'), { ttl: 300, timeout: 12000, key: 'yq:' + sym + range }); } catch { j = await Net.json(u('query2'), { ttl: 300, timeout: 12000, key: 'yq2:' + sym + range }); }
      const r = j.chart.result[0]; const m = r.meta; const closes = (r.indicators.quote[0].close || []);
      const price = m.regularMarketPrice; const prev = m.chartPreviousClose ?? m.previousClose;
      return { sym, price, prev, change: price - prev, pct: prev ? (price - prev) / prev * 100 : 0, currency: m.currency, series: closes.filter((x) => x != null), time: m.regularMarketTime * 1000, exchange: m.exchangeName, state: m.marketState, tz: m.exchangeTimezoneName };
    },
    async markets(symbols = MARKETS.map((m) => m.sym)) {
      const out = {}; const queue = symbols.slice();
      const worker = async () => { while (queue.length) { const s = queue.shift(); try { out[s] = await Feeds.quote(s); } catch (e) { out[s] = { sym: s, error: e.message }; } await sleep(120); } };
      await Promise.all([worker(), worker(), worker()]);
      return symbols.map((s) => ({ ...(MARKETS.find((m) => m.sym === s) || { sym: s, name: s }), ...out[s] }));
    },
    async crypto() {
      const j = await Net.json(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${CRYPTO.join(',')}&sparkline=true&price_change_percentage=24h`, { ttl: 300, timeout: 15000 });
      return j.map((c) => ({ id: c.id, sym: c.symbol.toUpperCase(), name: c.name, price: c.current_price, pct: c.price_change_percentage_24h, cap: c.market_cap, img: c.image, series: (c.sparkline_in_7d?.price || []).filter((_, i) => i % 4 === 0) }));
    },
    async fx(base = 'USD') { const j = await Net.json(`https://open.er-api.com/v6/latest/${base}`, { ttl: 3600 * 3 }); return { base, rates: j.rates, updated: j.time_last_update_utc }; },
    async onThisDay(d = new Date()) { const j = await Net.json(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`, { ttl: 3600 * 12 }); return (j.selected || []).map((e) => ({ year: e.year, text: e.text, page: e.pages?.[0]?.titles?.normalized, thumb: e.pages?.[0]?.thumbnail?.source, url: e.pages?.[0]?.content_urls?.desktop?.page })); },
    async wikiFeatured(d = new Date()) { const p = (n) => String(n).padStart(2, '0'); return Net.json(`https://en.wikipedia.org/api/rest_v1/feed/featured/${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`, { ttl: 3600 * 6 }); },
    async holidays(country, year = new Date().getFullYear()) {
      if (!country) return [];
      try { const j = await Net.json(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`, { ttl: 86400 * 7 }); return (Array.isArray(j) ? j : []).map((h) => ({ date: h.date, name: h.localName && h.localName !== h.name ? `${h.name} (${h.localName})` : h.name, global: h.global, types: h.types })); }
      catch { return []; }
    },
    WMO: {
      0: ['Clear sky', 'sun', 'moon'], 1: ['Mainly clear', 'sun', 'moon'], 2: ['Partly cloudy', 'cloud-sun', 'cloud'], 3: ['Overcast', 'cloud', 'cloud'], 45: ['Fog', 'cloud-fog', 'cloud-fog'], 48: ['Rime fog', 'cloud-fog', 'cloud-fog'],
      51: ['Light drizzle', 'cloud-rain', 'cloud-rain'], 53: ['Drizzle', 'cloud-rain', 'cloud-rain'], 55: ['Dense drizzle', 'cloud-rain', 'cloud-rain'], 56: ['Freezing drizzle', 'cloud-snow', 'cloud-snow'], 57: ['Freezing drizzle', 'cloud-snow', 'cloud-snow'],
      61: ['Light rain', 'cloud-rain', 'cloud-rain'], 63: ['Rain', 'cloud-rain', 'cloud-rain'], 65: ['Heavy rain', 'cloud-rain', 'cloud-rain'], 66: ['Freezing rain', 'cloud-snow', 'cloud-snow'], 67: ['Freezing rain', 'cloud-snow', 'cloud-snow'],
      71: ['Light snow', 'cloud-snow', 'cloud-snow'], 73: ['Snow', 'cloud-snow', 'cloud-snow'], 75: ['Heavy snow', 'cloud-snow', 'cloud-snow'], 77: ['Snow grains', 'cloud-snow', 'cloud-snow'],
      80: ['Rain showers', 'cloud-rain', 'cloud-rain'], 81: ['Rain showers', 'cloud-rain', 'cloud-rain'], 82: ['Violent showers', 'cloud-rain', 'cloud-rain'], 85: ['Snow showers', 'cloud-snow', 'cloud-snow'], 86: ['Heavy snow showers', 'cloud-snow', 'cloud-snow'],
      95: ['Thunderstorm', 'cloud-lightning', 'cloud-lightning'], 96: ['Thunderstorm, hail', 'cloud-lightning', 'cloud-lightning'], 99: ['Severe thunderstorm', 'cloud-lightning', 'cloud-lightning'],
    },
    wmo(code, isDay = 1) { const w = Feeds.WMO[code] || ['Unknown', 'cloud', 'cloud']; return { text: w[0], icon: isDay ? w[1] : w[2] }; },
    async weather(lat, lon, { days = 10 } = {}) {
      const cur = 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,visibility,dew_point_2m';
      const hourly = 'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,weather_code,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,is_day,pressure_msl,cape,freezing_level_height';
      const daily = 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,daylight_duration,sunshine_duration,uv_index_max,precipitation_sum,precipitation_hours,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant';
      return Net.json(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=${cur}&hourly=${hourly}&daily=${daily}&minutely_15=precipitation,temperature_2m&forecast_days=${days}&past_days=1&timezone=auto&forecast_minutely_15=24`, { ttl: 600, timeout: 15000 });
    },
    async air(lat, lon) {
      return Net.json(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,uv_index,alder_pollen,birch_pollen,grass_pollen,ragweed_pollen&hourly=us_aqi,pm2_5&forecast_days=2&timezone=auto`, { ttl: 1800, timeout: 15000 });
    },
    async geocode(q, count = 8) { const j = await Net.json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=${count}&language=en&format=json`, { ttl: 86400 }); return (j.results || []).map((r) => ({ name: r.name, admin: r.admin1, country: r.country, cc: r.country_code, lat: r.latitude, lon: r.longitude, tz: r.timezone, pop: r.population, elevation: r.elevation })); },
  };
  window.Feeds = Feeds;
})();
