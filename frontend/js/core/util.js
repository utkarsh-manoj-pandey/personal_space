/* Aether core runtime: DOM utils, formatters, bridge, network layer, settings + collections store. */
(function () {
  'use strict';

  // ------------------------------------------------------------------ DOM
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attr = esc;
  function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function on(root, evt, sel, fn, opts) {
    root.addEventListener(evt, (e) => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(e, t); }, opts);
  }
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const throttle = (fn, ms = 100) => { let last = 0, t; return (...a) => { const now = Date.now(); clearTimeout(t); if (now - last >= ms) { last = now; fn(...a); } else t = setTimeout(() => { last = Date.now(); fn(...a); }, ms - (now - last)); }; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const fileUrl = (p) => p ? (p.startsWith('file://') || p.startsWith('http') || p.startsWith('data:') ? p : 'file://' + encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F')) : '';
  const basename = (p) => String(p || '').split(/[\\/]/).pop();
  const stripHtml = (s) => { const d = document.createElement('div'); d.innerHTML = String(s || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
  const colorFor = (s) => { const hues = [12, 28, 45, 142, 168, 190, 212, 236, 262, 290, 320, 340]; let n = 0; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return `hsl(${hues[n % hues.length]} 62% 52%)`; };
  const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const copyText = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch { const ta = h('<textarea></textarea>'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return true; } };
  const download = (name, content, mime = 'text/plain') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

  // ------------------------------------------------------------------ formatters
  const nf = (o) => new Intl.NumberFormat(undefined, o);
  const fmt = {
    num: (n, d = 0) => (n == null || isNaN(n) ? '—' : nf({ maximumFractionDigits: d, minimumFractionDigits: d }).format(n)),
    compact: (n, d = 1) => (n == null || isNaN(n) ? '—' : nf({ notation: 'compact', maximumFractionDigits: d }).format(n)),
    money: (n, cur = 'USD', compact = false) => (n == null || isNaN(n) ? '—' : nf({ style: 'currency', currency: cur, notation: compact ? 'compact' : 'standard', maximumFractionDigits: compact ? 2 : (Math.abs(n) < 10 ? 4 : 2) }).format(n)),
    pct: (n, d = 1, sign = false) => (n == null || isNaN(n) ? '—' : (sign && n > 0 ? '+' : '') + n.toFixed(d) + '%'),
    bytes: (b) => { if (b == null || isNaN(b)) return '—'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; } return `${b.toFixed(b < 10 && i ? 1 : 0)} ${u[i]}`; },
    dur: (s) => { if (s == null || isNaN(s) || !isFinite(s)) return '0:00'; s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); },
    ms: (ms) => { const t = Math.max(0, ms); const h = Math.floor(t / 3600000), m = Math.floor((t % 3600000) / 60000), s = Math.floor((t % 60000) / 1000), cs = Math.floor((t % 1000) / 10); return (h ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(cs).padStart(2, '0'); },
    ago: (d) => { const t = d instanceof Date ? d : new Date(d); const s = (Date.now() - t.getTime()) / 1000; if (isNaN(s)) return ''; if (s < 45) return 'just now'; if (s < 3600) return Math.round(s / 60) + 'm ago'; if (s < 86400) return Math.round(s / 3600) + 'h ago'; if (s < 86400 * 7) return Math.round(s / 86400) + 'd ago'; return t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); },
    until: (d) => { const s = (new Date(d).getTime() - Date.now()) / 1000; if (s < 0) return fmt.ago(d); if (s < 3600) return 'in ' + Math.max(1, Math.round(s / 60)) + 'm'; if (s < 86400) return 'in ' + Math.round(s / 3600) + 'h'; return 'in ' + Math.round(s / 86400) + 'd'; },
    date: (d, o = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(d).toLocaleDateString(undefined, o),
    time: (d, o) => new Date(d).toLocaleTimeString(undefined, o || { hour: '2-digit', minute: '2-digit', hour12: !Store.get('ui.clock24') }),
    dt: (d) => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: !Store.get('ui.clock24') }),
    iso: (d = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; },
    plural: (n, w) => `${fmt.num(n)} ${w}${n === 1 ? '' : 's'}`,
    temp: (c, unit) => { if (c == null || isNaN(c)) return '—'; const u = unit || Store.get('units.temp'); return u === 'F' ? Math.round(c * 9 / 5 + 32) + '°' : Math.round(c) + '°'; },
    wind: (kmh) => { if (kmh == null) return '—'; const u = Store.get('units.wind'); if (u === 'mph') return Math.round(kmh / 1.609) + ' mph'; if (u === 'ms') return (kmh / 3.6).toFixed(1) + ' m/s'; if (u === 'kn') return Math.round(kmh / 1.852) + ' kn'; return Math.round(kmh) + ' km/h'; },
    dist: (km) => { if (km == null) return '—'; if (Store.get('units.distance') === 'mi') { const mi = km / 1.609344; return mi < 0.2 ? Math.round(mi * 5280) + ' ft' : mi.toFixed(mi < 10 ? 1 : 0) + ' mi'; } return km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(km < 10 ? 1 : 0) + ' km'; },
    precip: (mm) => (mm == null ? '—' : Store.get('units.precip') === 'in' ? (mm / 25.4).toFixed(2) + ' in' : (mm < 10 ? mm.toFixed(1) : Math.round(mm)) + ' mm'),
    pressure: (h) => (h == null ? '—' : Store.get('units.pressure') === 'inHg' ? (h * 0.02953).toFixed(2) + ' inHg' : Math.round(h) + ' hPa'),
    bearing: (deg) => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(((deg % 360) + 360) % 360 / 22.5) % 16],
    coord: (lat, lon, d = 4) => `${Math.abs(lat).toFixed(d)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(d)}°${lon >= 0 ? 'E' : 'W'}`,
    dms: (v, pos, neg) => { const a = Math.abs(v); const d = Math.floor(a), m = Math.floor((a - d) * 60), s = ((a - d - m / 60) * 3600).toFixed(1); return `${d}°${String(m).padStart(2, '0')}′${String(s).padStart(4, '0')}″${v >= 0 ? pos : neg}`; },
  };

  // ------------------------------------------------------------------ bridge
  let backend = null;
  const bridgeReady = new Promise((resolve) => {
    if (!(window.qt && window.qt.webChannelTransport)) { console.warn('[aether] QWebChannel not available — running in browser fallback mode'); resolve(null); return; }
    new QWebChannel(qt.webChannelTransport, (ch) => { backend = ch.objects.backend; window.backend = backend; resolve(backend); });
  });
  const LS = window.localStorage;
  const fallback = {
    kvGetAll: () => JSON.stringify(JSON.parse(LS.getItem('aether.kv') || '{}')),
    kvSet: (k, v) => { const o = JSON.parse(LS.getItem('aether.kv') || '{}'); o[k] = JSON.parse(v); LS.setItem('aether.kv', JSON.stringify(o)); return true; },
    storeList: (c) => LS.getItem('aether.c.' + c) || '[]',
    storePut: (c, j) => { const a = JSON.parse(LS.getItem('aether.c.' + c) || '[]'); const it = JSON.parse(j); it.id = it.id || uid(); const i = a.findIndex((x) => x.id === it.id); i >= 0 ? (a[i] = it) : a.push(it); LS.setItem('aether.c.' + c, JSON.stringify(a)); return JSON.stringify(it); },
    storeDelete: (c, id) => { const a = JSON.parse(LS.getItem('aether.c.' + c) || '[]').filter((x) => String(x.id) !== String(id)); LS.setItem('aether.c.' + c, JSON.stringify(a)); return true; },
  };
  function parse(r) {
    if (typeof r !== 'string') return r;
    const c = r.charAt(0);
    if (c === '{' || c === '[' || r === 'null') { try { return JSON.parse(r); } catch { return r; } }
    return r;
  }
  async function api(name, ...args) {
    const b = await bridgeReady;
    if (!b || typeof b[name] !== 'function') {
      if (fallback[name]) return parse(fallback[name](...args));
      throw new Error(`Backend method unavailable: ${name}`);
    }
    return new Promise((resolve, reject) => {
      try { b[name](...args, (res) => { const v = parse(res); if (v && typeof v === 'object' && !Array.isArray(v) && v.error && Object.keys(v).length === 1) reject(new Error(v.error)); else resolve(v); }); }
      catch (e) { reject(e); }
    });
  }
  const hasBackend = () => !!backend;
  // native (Python) HTTP GET for Origin-sensitive APIs; results arrive via the fetchDone signal
  const nativeWaiters = new Map();
  bridgeReady.then((b) => { if (b && b.fetchDone) b.fetchDone.connect((id, status, body) => { const w = nativeWaiters.get(id); if (!w) return; nativeWaiters.delete(id); status >= 200 && status < 300 ? w.resolve(body) : w.reject(new Error(status ? `HTTP ${status}` : body || 'Network error')); }); });
  async function nativeGet(url, headers = {}, timeout = 35000) {
    const b = await bridgeReady; if (!b || !b.nativeFetch) throw new Error('Native fetch unavailable');
    const id = uid();
    return new Promise((resolve, reject) => { nativeWaiters.set(id, { resolve, reject }); setTimeout(() => { if (nativeWaiters.delete(id)) reject(new Error('Request timed out')); }, timeout); b.nativeFetch(id, url, JSON.stringify(headers)); });
  }
  const NATIVE_HOSTS = ['api.worldbank.org'];
  async function icyMeta(url) { const b = await bridgeReady; if (!b || !b.icyMeta) throw new Error('unavailable'); const id = uid(); return new Promise((resolve, reject) => { nativeWaiters.set(id, { resolve: (t) => resolve(JSON.parse(t)), reject }); setTimeout(() => { if (nativeWaiters.delete(id)) reject(new Error('timeout')); }, 15000); b.icyMeta(id, url); }); }

  // ------------------------------------------------------------------ IndexedDB cache
  const Cache = (() => {
    const mem = new Map();
    let dbp = null;
    const db = () => dbp || (dbp = new Promise((res) => {
      try {
        const r = indexedDB.open('aether-cache', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('c');
        r.onsuccess = () => res(r.result); r.onerror = () => res(null);
      } catch { res(null); }
    }));
    async function get(k) {
      if (mem.has(k)) return mem.get(k);
      const d = await db(); if (!d) return null;
      return new Promise((res) => { try { const q = d.transaction('c').objectStore('c').get(k); q.onsuccess = () => { if (q.result) mem.set(k, q.result); res(q.result || null); }; q.onerror = () => res(null); } catch { res(null); } });
    }
    async function set(k, v) {
      const rec = { t: Date.now(), v }; mem.set(k, rec);
      const d = await db(); if (!d) return;
      try { d.transaction('c', 'readwrite').objectStore('c').put(rec, k); } catch { /* quota */ }
    }
    async function clear() { mem.clear(); const d = await db(); if (d) try { d.transaction('c', 'readwrite').objectStore('c').clear(); } catch { } }
    async function size() { const d = await db(); if (!d) return 0; return new Promise((res) => { try { const q = d.transaction('c').objectStore('c').count(); q.onsuccess = () => res(q.result); } catch { res(0); } }); }
    return { get, set, clear, size, mem };
  })();

  // ------------------------------------------------------------------ network
  const inflight = new Map();
  const Net = {
    online: () => !Store.get('net.offline') && navigator.onLine !== false,
    async fetch(url, o = {}) {
      const { type = 'json', ttl = 0, timeout = 15000, key = url, headers, method = 'GET', body, force = false } = o;
      const ck = 'n:' + key;
      let cached = null;
      if (ttl > 0 && !force) {
        cached = await Cache.get(ck);
        if (cached && Date.now() - cached.t < ttl * 1000) return cached.v;
      }
      if (!Net.online()) { if (cached) return cached.v; if (ttl > 0) { const c = await Cache.get(ck); if (c) return c.v; } throw new Error('Offline mode'); }
      const fk = method + ' ' + url + (body ? hash(String(body)) : '');
      if (inflight.has(fk)) return inflight.get(fk);
      const p = (async () => {
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), timeout);
        const viaNative = async () => { const txt = await nativeGet(url, headers || {}, timeout + 5000); return type === 'json' ? JSON.parse(txt) : txt; };
        const attempt = async () => {
          if (method === 'GET' && type !== 'blob' && (o.native || NATIVE_HOSTS.some((h) => url.includes('//' + h)))) return viaNative();
          let r;
          try { r = await fetch(url, { method, headers, body, signal: ctl.signal, cache: 'no-store', credentials: 'omit' }); }
          catch (e) { if (e.name !== 'AbortError' && method === 'GET' && type !== 'blob' && hasBackend()) return viaNative(); throw e; }
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return type === 'json' ? r.json() : type === 'blob' ? r.blob() : r.text();
        };
        try {
          let v, tries = method === 'GET' ? (o.retries ?? 2) : 0;
          for (;;) {
            try { v = await attempt(); break; }
            catch (e) { const transient = /HTTP 5\d\d|Network error|timed out|Failed to fetch/i.test(e.message) && e.name !== 'AbortError'; if (tries-- > 0 && transient) { await sleep(700 * (3 - tries)); continue; } throw e; }
          }
          if (ttl > 0 && type !== 'blob') Cache.set(ck, v);
          return v;
        } catch (e) {
          const c = cached || (ttl > 0 ? await Cache.get(ck) : null);
          if (c) return c.v; // stale-if-error
          throw e.name === 'AbortError' ? new Error('Request timed out') : e;
        } finally { clearTimeout(tm); inflight.delete(fk); }
      })();
      inflight.set(fk, p);
      return p;
    },
    json: (url, o = {}) => Net.fetch(url, { ...o, type: 'json' }),
    text: (url, o = {}) => Net.fetch(url, { ...o, type: 'text' }),
    async cachedAt(key) { const c = await Cache.get('n:' + key); return c ? c.t : null; },

    // ---------------------------------------------------------------- RSS / Atom
    parseFeed(xml, sourceName = '') {
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      if (doc.querySelector('parsererror')) {
        const doc2 = new DOMParser().parseFromString(xml, 'text/html');
        if (!doc2.querySelector('item, entry')) return { title: sourceName, items: [] };
        return Net._parseDoc(doc2, sourceName);
      }
      return Net._parseDoc(doc, sourceName);
    },
    _parseDoc(doc, sourceName) {
      const txt = (el, ...names) => { for (const n of names) { const x = el.getElementsByTagName(n)[0]; if (x && x.textContent) return x.textContent.trim(); } return ''; };
      const chTitle = txt(doc, 'title') || sourceName;
      const nodes = Array.from(doc.getElementsByTagName('item')).concat(Array.from(doc.getElementsByTagName('entry')));
      const items = nodes.map((n) => {
        let link = txt(n, 'link');
        if (!link) { const l = Array.from(n.getElementsByTagName('link')).find((x) => !x.getAttribute('rel') || x.getAttribute('rel') === 'alternate') || n.getElementsByTagName('link')[0]; link = l ? l.getAttribute('href') || '' : ''; }
        if (!link) link = txt(n, 'guid', 'id');
        const rawDesc = txt(n, 'content:encoded', 'description', 'summary', 'content', 'media:description');
        let img = '';
        const mc = n.getElementsByTagName('media:content')[0] || n.getElementsByTagName('media:thumbnail')[0];
        if (mc) img = mc.getAttribute('url') || '';
        if (!img) { const enc = n.getElementsByTagName('enclosure')[0]; if (enc && /image/.test(enc.getAttribute('type') || '')) img = enc.getAttribute('url') || ''; }
        if (!img) { const m = /<img[^>]+src=["']([^"']+)["']/i.exec(rawDesc); if (m) img = m[1]; }
        const srcEl = n.getElementsByTagName('source')[0];
        let source = srcEl ? srcEl.textContent.trim() : '';
        let title = stripHtml(txt(n, 'title'));
        if (!source && / - [^-]{2,40}$/.test(title) && /news\.google/.test(link)) { const i = title.lastIndexOf(' - '); source = title.slice(i + 3); title = title.slice(0, i); }
        else if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
        const dateStr = txt(n, 'pubDate', 'published', 'updated', 'dc:date', 'a10:updated');
        const d = dateStr ? new Date(dateStr) : null;
        return {
          title, link: link.trim(), source: source || sourceName || chTitle,
          summary: stripHtml(rawDesc).slice(0, 600), html: rawDesc,
          image: img && !/feedburner|pixel|1x1|spacer/i.test(img) ? img.replace(/&amp;/g, '&') : '',
          date: d && !isNaN(d) ? d.toISOString() : null,
          author: txt(n, 'dc:creator', 'author'),
          categories: Array.from(n.getElementsByTagName('category')).map((c) => c.textContent.trim() || c.getAttribute('term')).filter(Boolean).slice(0, 5),
        };
      }).filter((i) => i.title && i.link);
      return { title: chTitle, items };
    },
    async rss(url, { ttl = 600, name = '', timeout = 15000 } = {}) {
      const xml = await Net.text(url, { ttl, timeout });
      return Net.parseFeed(xml, name);
    },
    googleNews(query, { hl = 'en-US', gl = 'US', ttl = 900 } = {}) {
      const lang = hl.split('-')[0];
      const u = query
        ? `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&ceid=${gl}:${lang}`
        : `https://news.google.com/rss?hl=${hl}&gl=${gl}&ceid=${gl}:${lang}`;
      return Net.rss(u, { ttl, name: 'Google News' });
    },
    googleTopic(topic, { hl = 'en-US', gl = 'US', ttl = 900 } = {}) {
      const lang = hl.split('-')[0];
      return Net.rss(`https://news.google.com/rss/headlines/section/topic/${topic}?hl=${hl}&gl=${gl}&ceid=${gl}:${lang}`, { ttl, name: 'Google News' });
    },
  };

  // ------------------------------------------------------------------ YouTube (key-less)
  const YT = {
    embed(id, { mute = true, autoplay = true, controls = true } = {}) {
      return `https://www.youtube.com/embed/${id}?autoplay=${autoplay ? 1 : 0}&mute=${mute ? 1 : 0}&playsinline=1&rel=0&modestbranding=1&controls=${controls ? 1 : 0}&iv_load_policy=3`;
    },
    async channelLive(channelId) {
      const html = await Net.text(`https://www.youtube.com/channel/${channelId}/live`, { ttl: 600, timeout: 15000 });
      const vid = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/.exec(html);
      const live = /"isLiveNow":true|"isLive":true|"style":"LIVE"/.test(html);
      const title = /<meta property="og:title" content="([^"]*)"/.exec(html);
      const thumb = /<meta property="og:image" content="([^"]*)"/.exec(html);
      const decode = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
      return { videoId: vid ? vid[1] : null, live: !!(vid && live), title: title ? decode(title[1]) : '', thumb: thumb ? thumb[1] : '' };
    },
    _walk(o, out) {
      if (Array.isArray(o)) { for (const x of o) YT._walk(x, out); return; }
      if (!o || typeof o !== 'object') return;
      if (o.videoRenderer) {
        const v = o.videoRenderer;
        const runs = (x) => (x && x.runs ? x.runs.map((r) => r.text).join('') : x && x.simpleText) || '';
        const badges = JSON.stringify(v.badges || []) + JSON.stringify(v.thumbnailOverlays || []);
        out.push({ id: v.videoId, title: runs(v.title), channel: runs(v.ownerText), live: /LIVE/.test(badges), viewers: runs(v.viewCountText), thumb: `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg` });
        return;
      }
      for (const k in o) YT._walk(o[k], out);
    },
    async search(q, { live = true, ttl = 1800 } = {}) {
      const u = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}${live ? '&sp=EgJAAQ%253D%253D' : ''}`;
      const html = await Net.text(u, { ttl, timeout: 15000 });
      const m = /var ytInitialData = (\{.*?\});<\/script>/s.exec(html) || /ytInitialData"\]\s*=\s*(\{.*?\});/s.exec(html);
      if (!m) return [];
      const out = []; YT._walk(JSON.parse(m[1]), out);
      return live ? out.filter((x) => x.live) : out;
    },
    parseUrl(s) {
      s = String(s || '').trim();
      let m = /(?:youtube\.com\/(?:watch\?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(s); if (m) return { type: 'video', id: m[1] };
      m = /youtube\.com\/channel\/(UC[\w-]{22})/.exec(s) || /^(UC[\w-]{22})$/.exec(s); if (m) return { type: 'channel', id: m[1] };
      m = /^([\w-]{11})$/.exec(s); if (m) return { type: 'video', id: m[1] };
      return null;
    },
  };

  // ------------------------------------------------------------------ settings store
  const DEFAULTS = {
    'user.name': '', 'ui.theme': 'dark', 'ui.accent': '#6366f1', 'ui.density': 'normal', 'ui.fontSize': 13.5, 'ui.zoom': 1,
    'ui.motion': 'full', 'ui.sidebarCollapsed': false, 'ui.startModule': 'home', 'ui.navOrder': null, 'ui.navHidden': [],
    'ui.clock24': true, 'ui.showSeconds': true, 'ui.restoreLast': true, 'ui.lastModule': 'home', 'ui.glass': true,
    'loc.name': '', 'loc.lat': null, 'loc.lon': null, 'loc.country': '', 'loc.auto': true,
    'units.temp': 'C', 'units.wind': 'kmh', 'units.precip': 'mm', 'units.distance': 'km', 'units.pressure': 'hPa',
    'cal.weekStart': 1, 'cal.holidays': true, 'cal.holidayCountry': '', 'cal.defaultView': 'month', 'cal.workStart': 8, 'cal.workEnd': 19,
    'news.edition': 'IN', 'news.refreshMin': 15, 'news.showImages': true, 'news.defaultTab': 'briefing', 'news.disabledSources': [],
    'wm.refreshSec': 120, 'wm.layers': { quakes: true, disasters: true, eonet: true, iss: true, outages: true, hotspots: true, flights: false, terminator: true, labels: true }, 'wm.minMag': 2.5, 'wm.view': 'map', 'wm.liveChannel': 'UCNye-wNBqNL5ZzHSJj3l8Bg',
    'maps.base': 'dark', 'maps.labels': true, 'maps.profile': 'auto', 'maps.lastView': null,
    'weather.locations': [], 'weather.active': 0, 'weather.animate': true,
    'media.volume': 0.8, 'media.eq': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'media.eqPreset': 'Flat', 'media.visualizer': 'bars', 'media.crossfade': 0, 'media.musicFolders': [], 'media.videoFolders': [], 'media.imageFolders': [],
    'radio.country': '', 'radio.hideBroken': true,
    'clock.cities': ['UTC', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'],
    'clock.pomodoro': { work: 25, short: 5, long: 15, every: 4, autoStart: false }, 'clock.alarmSound': 'chime', 'clock.alarmVolume': 0.7,
    'calc.angle': 'deg', 'calc.precision': 10,
    'browser.restoreTabs': false,
    'games.difficulty': 'Medium', 'games.sound': true,
    'net.offline': false, 'notify.desktop': true, 'notify.sound': true,
    'home.widgets': ['hero', 'agenda', 'weather', 'tasks', 'news', 'markets', 'world', 'system', 'notes', 'quick'],
  };
  const Store = {
    data: {}, listeners: {},
    async load() {
      await bridgeReady;
      try { Store.data = (await api('kvGetAll')) || {}; } catch (e) { console.error('settings load failed', e); Store.data = {}; }
    },
    get(k) { return k in Store.data ? Store.data[k] : (k in DEFAULTS ? structuredClone(DEFAULTS[k]) : undefined); },
    set(k, v) {
      Store.data[k] = v;
      api('kvSet', k, JSON.stringify(v)).catch((e) => console.error('kvSet', k, e));
      (Store.listeners[k] || []).forEach((fn) => { try { fn(v); } catch (e) { console.error(e); } });
      (Store.listeners['*'] || []).forEach((fn) => { try { fn(k, v); } catch (e) { console.error(e); } });
    },
    reset(k) { delete Store.data[k]; api('kvDelete', k).catch(() => { }); (Store.listeners[k] || []).forEach((fn) => fn(Store.get(k))); },
    on(k, fn) { (Store.listeners[k] = Store.listeners[k] || []).push(fn); return () => { Store.listeners[k] = Store.listeners[k].filter((f) => f !== fn); }; },
    defaults: DEFAULTS,
  };
  // schemaless collections in workspace.db
  const Coll = {
    list: (c) => api('storeList', c).then((r) => (Array.isArray(r) ? r : [])),
    put: (c, item) => api('storePut', c, JSON.stringify(item)),
    putMany: (c, items) => api('storePutMany', c, JSON.stringify(items)),
    del: (c, id) => api('storeDelete', c, String(id)),
    clear: (c) => api('storeClear', c),
  };

  // simple event bus
  const Bus = { l: {}, on(e, f) { (this.l[e] = this.l[e] || []).push(f); return () => (this.l[e] = this.l[e].filter((x) => x !== f)); }, emit(e, d) { (this.l[e] || []).forEach((f) => { try { f(d); } catch (err) { console.error(err); } }); } };

  // geodesy helpers
  const Geo = {
    R: 6371.0088,
    rad: (d) => d * Math.PI / 180, deg: (r) => r * 180 / Math.PI,
    dist(a, b, c, d) { const p1 = Geo.rad(a), p2 = Geo.rad(c), dp = Geo.rad(c - a), dl = Geo.rad(d - b); const x = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 2 * Geo.R * Math.asin(Math.sqrt(x)); },
    bearing(a, b, c, d) { const p1 = Geo.rad(a), p2 = Geo.rad(c), dl = Geo.rad(d - b); return (Geo.deg(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl))) + 360) % 360; },
    // Solar position → subsolar point, used for day/night terminator
    subsolar(date = new Date()) {
      const d = (date.getTime() / 86400000) + 2440587.5 - 2451545.0;
      const g = Geo.rad((357.529 + 0.98560028 * d) % 360), q = (280.459 + 0.98564736 * d) % 360;
      const L = Geo.rad(q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)), e = Geo.rad(23.439 - 0.00000036 * d);
      const dec = Math.asin(Math.sin(e) * Math.sin(L));
      const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
      const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
      let lon = Geo.deg(ra) - gmst * 15; lon = ((lon + 540) % 360) - 180;
      return { lat: Geo.deg(dec), lon };
    },
    terminator(date = new Date()) {
      const s = Geo.subsolar(date); const pts = [];
      for (let lon = -180; lon <= 180; lon += 2) {
        const lat = Geo.deg(Math.atan(-Math.cos(Geo.rad(lon - s.lon)) / Math.tan(Geo.rad(s.lat))));
        pts.push([lat, lon]);
      }
      const dark = s.lat > 0 ? -90 : 90;
      return [[dark, -180], ...pts, [dark, 180]];
    },
    sunTimes(lat, lon, date = new Date()) {
      const rad = Math.PI / 180, dayMs = 86400000, J1970 = 2440588, J2000 = 2451545;
      const toJ = (d) => d.valueOf() / dayMs - 0.5 + J1970, fromJ = (j) => new Date((j + 0.5 - J1970) * dayMs);
      const e = rad * 23.4397, d = toJ(date) - J2000, lw = rad * -lon, phi = rad * lat;
      const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
      const ds = 0.0009 + lw / (2 * Math.PI) + n;
      const M = rad * (357.5291 + 0.98560028 * ds);
      const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
      const L = M + C + rad * 102.9372 + Math.PI;
      const dec = Math.asin(Math.sin(e) * Math.sin(L));
      const Jnoon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
      const hAt = (h) => { const w = Math.acos((Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec))); return w; };
      const out = { noon: fromJ(Jnoon) };
      for (const [name, h] of [['sun', -0.833], ['civil', -6], ['nautical', -12], ['astro', -18], ['golden', 6]]) {
        const w = hAt(h * rad);
        if (isNaN(w)) { out[name + 'Rise'] = out[name + 'Set'] = null; continue; }
        const Jset = J2000 + 0.0009 + (w + lw) / (2 * Math.PI) + n + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
        out[name + 'Set'] = fromJ(Jset); out[name + 'Rise'] = fromJ(Jnoon - (Jset - Jnoon));
      }
      out.sunrise = out.sunRise; out.sunset = out.sunSet;
      return out;
    },
    moon(date = new Date()) {
      const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
      const age = (((date.getTime() / 86400000 - ref) % syn) + syn) % syn;
      const phase = age / syn; const illum = (1 - Math.cos(2 * Math.PI * phase)) / 2;
      const names = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
      return { age, phase, illum, name: names[Math.round(phase * 8) % 8] };
    },
  };

  Object.assign(window, { icyMeta, $, $$, esc, attr, h, on, debounce, throttle, sleep, clamp, uid, hash, pick, fileUrl, basename, stripHtml, colorFor, initials, copyText, download, fmt, api, hasBackend, bridgeReady, Cache, Net, YT, Store, Coll, Bus, Geo });
})();
